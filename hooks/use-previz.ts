"use client"

import { getDefaultStore, useSetAtom } from "jotai"
import { useCallback } from "react"

import {
  deleteUploadedAndGeneratedMedia,
  fetchPrevizLayout,
  fetchPrevizModel,
  persistUploadedMedia,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  previzAtom,
  effectivePrevizHighFidelityAtom,
  previzHighFidelityAtom,
  previzSubjectsAtom,
  sceneBriefAtom,
  sceneImagesAtom,
  sceneStillImageAtom,
  sceneStyleBlendAtom,
} from "@/lib/atoms"
import {
  MediaCategory,
  PREVIZ_MODEL_CONCURRENCY,
} from "@/lib/pipeline/constants"
import type {
  PrevizAsset,
  PrevizCamera,
  PrevizEdit,
  PrevizLayout,
  PrevizSetPiece,
  PrevizState,
} from "@/lib/pipeline/types"
import { previzHistoryAtom } from "@/lib/previz/editor-atoms"
import {
  emptyHistory,
  historyFor,
  recordHistory,
  snapshotWorld,
  stepBack,
  stepForward,
  type PrevizWorldSnapshot,
} from "@/lib/previz/history"
import { planPrevizAssets } from "@/lib/previz/layout"
import {
  finishPrevizBuild,
  finishPrevizLayoutOnly,
  isPrevizBuilding,
} from "@/lib/previz/machine"
import { listPrevizObjects, nextSetCopyId } from "@/lib/previz/objects"
import { getPrevizSnapshotKey } from "@/lib/previz/snapshot"
import { transformsEqual } from "@/lib/previz/transform"
import {
  useAbortableRun,
  useThreadedRuns,
  withThreadJob,
  writeThreadField,
} from "@/lib/runs"
import { getErrorMessage, runWithConcurrency } from "@/lib/utils"

const EMPTY_PREVIZ: PrevizState = {
  addedSetPieces: [],
  assets: [],
  blockingCamera: null,
  edits: {},
  hiddenIds: [],
  layout: null,
  removedIds: [],
  status: "idle",
  useInBursts: true,
}

/** Offset in metres of a duplicated set piece from the one it copies. */
const DUPLICATE_OFFSET = 0.5

/** The world as the layout agent left it: no edits, copies, hidden or deleted pieces. */
const UNEDITED_WORLD = {
  addedSetPieces: [],
  blockingCamera: null,
  edits: {},
  hiddenIds: [],
  removedIds: [],
} satisfies PrevizWorldSnapshot

/** True when every subject already has a placement in `layout`. */
function layoutCoversSubjects(
  layout: PrevizLayout | null,
  subjectIds: readonly string[]
): boolean {
  if (!layout) return false
  const placed = new Set(layout.placements.map((item) => item.assetId))
  return subjectIds.every((id) => placed.has(id))
}

/**
 * Manages `06 · Previz`: has the layout agent block the scene, builds one 3D
 * mesh per character and prop (reusing every mesh whose source image did not
 * change), and keeps the user's edits and the blocking frame in `previzAtom`.
 *
 * Writes go through `writeThreadField`, so a build keeps landing in its own
 * thread when the user switches away and back while meshes are generating.
 */
export function usePreviz() {
  const setPreviz = useSetAtom(previzAtom)
  const setHighFidelity = useSetAtom(previzHighFidelityAtom)
  const buildRun = useThreadedRuns()
  const snapshotRun = useAbortableRun()

  /** Applies `update` to `threadId`'s previz, active or generating in the background. */
  function patchPreviz(
    threadId: string,
    update: (previz: PrevizState) => PrevizState
  ) {
    writeThreadField(threadId, "previz", (prev) => (prev ? update(prev) : prev))
  }

  function patchAsset(
    threadId: string,
    assetId: string,
    patch: Partial<PrevizAsset>
  ) {
    patchPreviz(threadId, (previz) => ({
      ...previz,
      assets: previz.assets.map((asset) =>
        asset.id === assetId ? { ...asset, ...patch } : asset
      ),
    }))
  }

  async function buildAsset(
    threadId: string,
    asset: Pick<PrevizAsset, "id" | "kind" | "label" | "sourceImageUrl">,
    signal: AbortSignal
  ): Promise<void> {
    try {
      const modelUrl = await fetchPrevizModel(
        {
          kind: asset.kind,
          label: asset.label,
          sourceImageUrl: asset.sourceImageUrl,
          threadId,
        },
        signal
      )
      if (signal.aborted) return
      patchAsset(threadId, asset.id, {
        error: undefined,
        modelUrl,
        status: "ready",
      })
    } catch (error) {
      if (signal.aborted) return
      patchAsset(threadId, asset.id, {
        error: getErrorMessage(error, "3D model build failed."),
        status: "error",
      })
    }
  }

  async function requestLayout(
    threadId: string,
    signal: AbortSignal
  ): Promise<string | null> {
    const store = getDefaultStore()
    const sceneImages = store.get(sceneImagesAtom)
    const sceneStill = sceneImages[0] ?? store.get(sceneStillImageAtom)
    const sceneStyleBlend =
      sceneImages.length > 1
        ? store.get(sceneStyleBlendAtom).trim() || undefined
        : undefined
    const { subjects } = store.get(previzSubjectsAtom)
    if (!sceneStill) return "Upload a scene still first."

    try {
      const layout = await fetchPrevizLayout(
        {
          sceneBrief: store.get(sceneBriefAtom).trim() || undefined,
          sceneStillDataUri: sceneStill,
          sceneStillDataUris: sceneImages.length > 0 ? sceneImages : [sceneStill],
          sceneStyleBlend,
          subjects: subjects.map((subject) => ({
            assetId: subject.id,
            imageUrl: subject.sourceImageUrl,
            label: subject.label,
          })),
        },
        signal
      )
      if (signal.aborted) return null
      patchPreviz(threadId, (previz) => ({
        ...previz,
        ...UNEDITED_WORLD,
        layout,
      }))
      if (store.get(activeThreadIdAtom) === threadId) {
        store.set(previzHistoryAtom, emptyHistory(threadId))
      }
      return null
    } catch (error) {
      if (signal.aborted) return null
      return getErrorMessage(error, "Previz layout failed.")
    }
  }

  /** Lays out the scene, then builds a mesh for each character and prop that has none yet. */
  async function buildPreviz(): Promise<void> {
    const store = getDefaultStore()
    const threadId = store.get(activeThreadIdAtom)
    const { missingSheets, subjects } = store.get(previzSubjectsAtom)
    if (!store.get(sceneStillImageAtom) || subjects.length === 0) return
    if (isPrevizBuilding(store.get(previzAtom))) return

    const existing = store.get(previzAtom)
    if (missingSheets > 0) {
      setPreviz({
        ...(existing ?? EMPTY_PREVIZ),
        error: "Wait for every character sheet to finish, then build previz.",
        status: "error",
      })
      return
    }

    const controller = buildRun.start(threadId)
    const { assets, toBuild } = planPrevizAssets(
      existing?.assets ?? [],
      subjects,
      Date.now(),
      store.get(effectivePrevizHighFidelityAtom)
    )
    const needsLayout = !layoutCoversSubjects(
      existing?.layout ?? null,
      subjects.map((subject) => subject.id)
    )

    setPreviz({
      ...(existing ?? EMPTY_PREVIZ),
      assets,
      error: undefined,
      status: "generating",
    })

    await withThreadJob(threadId, async () => {
      const [layoutError] = await Promise.all([
        needsLayout
          ? requestLayout(threadId, controller.signal)
          : Promise.resolve(null),
        runWithConcurrency(toBuild, PREVIZ_MODEL_CONCURRENCY, (assetId) => {
          const asset = assets.find((item) => item.id === assetId)
          return asset
            ? buildAsset(threadId, asset, controller.signal)
            : Promise.resolve()
        }),
      ])
      if (controller.signal.aborted) return

      patchPreviz(threadId, (previz) => finishPrevizBuild(previz, layoutError))
    })
  }

  /** Has the layout agent place everything again, keeping every built mesh. */
  async function reblockPreviz(): Promise<void> {
    const store = getDefaultStore()
    const threadId = store.get(activeThreadIdAtom)
    const existing = store.get(previzAtom)
    if (!existing || isPrevizBuilding(existing)) return

    const controller = buildRun.start(threadId)
    setPreviz({ ...existing, error: undefined, status: "generating" })

    await withThreadJob(threadId, async () => {
      const layoutError = await requestLayout(threadId, controller.signal)
      if (controller.signal.aborted) return

      patchPreviz(threadId, (previz) =>
        finishPrevizLayoutOnly(previz, layoutError)
      )
    })
  }

  /** Builds the mesh of one failed character or prop again. */
  async function retryPrevizAsset(assetId: string): Promise<void> {
    const store = getDefaultStore()
    const threadId = store.get(activeThreadIdAtom)
    const previz = store.get(previzAtom)
    const asset = previz?.assets.find((item) => item.id === assetId)
    if (!previz || !asset || asset.status === "generating") return
    if (isPrevizBuilding(previz)) return
    if (!store.get(effectivePrevizHighFidelityAtom)) return

    const controller = buildRun.start(threadId)
    patchAsset(threadId, assetId, {
      error: undefined,
      startedAt: Date.now(),
      status: "generating",
    })
    patchPreviz(threadId, (current) => ({ ...current, status: "generating" }))

    await withThreadJob(threadId, async () => {
      await buildAsset(threadId, asset, controller.signal)
      if (controller.signal.aborted) return
      patchPreviz(threadId, (current) => finishPrevizLayoutOnly(current, null))
    })
  }

  /**
   * Applies one user edit of the world and records the state before it, so it
   * can be undone. Returns without a history step when `update` changes nothing.
   */
  function commitWorld(update: (previz: PrevizState) => PrevizState) {
    const store = getDefaultStore()
    const previz = store.get(previzAtom)
    if (!previz) return
    const next = update(previz)
    if (next === previz) return
    const threadId = store.get(activeThreadIdAtom)
    store.set(
      previzHistoryAtom,
      recordHistory(
        historyFor(store.get(previzHistoryAtom), threadId),
        snapshotWorld(previz)
      )
    )
    store.set(previzAtom, next)
  }

  function stepWorld(direction: "redo" | "undo") {
    const store = getDefaultStore()
    const previz = store.get(previzAtom)
    if (!previz || previz.status === "generating") return
    const threadId = store.get(activeThreadIdAtom)
    const history = historyFor(store.get(previzHistoryAtom), threadId)
    const step = (direction === "undo" ? stepBack : stepForward)(
      history,
      snapshotWorld(previz)
    )
    if (!step) return
    store.set(previzHistoryAtom, step.history)
    store.set(previzAtom, { ...previz, ...step.snapshot })
  }

  /** Sets, or with `null` clears, the user's transform of one object other than the camera. */
  function transformPrevizObject(id: string, edit: PrevizEdit | null) {
    commitWorld((previz) => {
      const current = previz.edits[id]
      if (!edit && !current) return previz
      if (edit && current && transformsEqual(edit, current)) return previz
      const edits = { ...previz.edits }
      if (edit) edits[id] = edit
      else delete edits[id]
      return { ...previz, edits }
    })
  }

  /** Copies a set piece beside the original and returns the copy's id. */
  function duplicatePrevizSetPiece(id: string): string | null {
    const previz = getDefaultStore().get(previzAtom)
    const source = previz
      ? listPrevizObjects(previz).find((item) => item.id === id)
      : null
    if (!previz || !source || source.source.type !== "set") return null

    const copyId = nextSetCopyId(previz)
    const { position } = source.transform
    commitWorld((current) => ({
      ...current,
      addedSetPieces: [
        ...current.addedSetPieces,
        { ...(source.source as { piece: PrevizSetPiece }).piece, id: copyId },
      ],
      edits: {
        ...current.edits,
        [copyId]: {
          ...source.transform,
          position: {
            ...position,
            x: position.x + DUPLICATE_OFFSET,
            z: position.z + DUPLICATE_OFFSET,
          },
        },
      },
    }))
    return copyId
  }

  /** Deletes a set piece. A copy is dropped for good; a laid-out piece comes back with a reset. */
  function removePrevizSetPiece(id: string) {
    commitWorld((previz) => {
      const edits = { ...previz.edits }
      delete edits[id]
      const hiddenIds = previz.hiddenIds.filter((item) => item !== id)
      if (previz.addedSetPieces.some((piece) => piece.id === id)) {
        return {
          ...previz,
          addedSetPieces: previz.addedSetPieces.filter(
            (piece) => piece.id !== id
          ),
          edits,
          hiddenIds,
        }
      }
      if (!previz.layout?.setPieces.some((piece) => piece.id === id)) {
        return previz
      }
      return {
        ...previz,
        edits,
        hiddenIds,
        removedIds: [...previz.removedIds, id],
      }
    })
  }

  function setPrevizObjectHidden(id: string, hidden: boolean) {
    commitWorld((previz) => {
      if (previz.hiddenIds.includes(id) === hidden) return previz
      return {
        ...previz,
        hiddenIds: hidden
          ? [...previz.hiddenIds, id]
          : previz.hiddenIds.filter((item) => item !== id),
      }
    })
  }

  /** Shows every hidden set piece again. */
  function showAllPrevizObjects() {
    commitWorld((previz) =>
      previz.hiddenIds.length === 0 ? previz : { ...previz, hiddenIds: [] }
    )
  }

  /** Puts every object back as the layout agent placed it. The camera is left alone. */
  function resetPrevizWorld() {
    commitWorld((previz) => ({
      ...previz,
      addedSetPieces: [],
      edits: {},
      hiddenIds: [],
      removedIds: [],
    }))
  }

  function undoPreviz() {
    stepWorld("undo")
  }

  function redoPreviz() {
    stepWorld("redo")
  }

  function setPrevizBlockingCamera(camera: PrevizCamera | null) {
    commitWorld((previz) => ({ ...previz, blockingCamera: camera }))
  }

  function setPrevizHighFidelity(highFidelity: boolean) {
    setHighFidelity(highFidelity)
  }

  function setPrevizUseInBursts(useInBursts: boolean) {
    setPreviz((prev) => (prev ? { ...prev, useInBursts } : prev))
  }

  /** Uploads a rendered blocking frame and accepts it only if its world revision remains current. */
  async function savePrevizSnapshot(
    dataUri: string,
    snapshotKey: string
  ): Promise<void> {
    const store = getDefaultStore()
    const threadId = store.get(activeThreadIdAtom)
    const snapshot = snapshotRun.start()
    try {
      const { url } = await persistUploadedMedia({
        category: MediaCategory.Previz,
        dataUri,
        prefix: "previz-frame",
        threadId,
      })
      const previz = store.get(previzAtom)
      if (
        snapshot.signal.aborted ||
        store.get(activeThreadIdAtom) !== threadId ||
        !previz ||
        getPrevizSnapshotKey(
          previz,
          store.get(effectivePrevizHighFidelityAtom)
        ) !== snapshotKey
      ) {
        void deleteUploadedAndGeneratedMedia([url]).catch(() => undefined)
        return
      }

      const previous = previz.snapshotUrl
      const burst = store.get(burstRunAtom)
      setPreviz({ ...previz, snapshotKey, snapshotUrl: url })
      if (
        previous &&
        previous !== burst?.inputs?.previzImage &&
        burst?.status !== "waiting"
      ) {
        void deleteUploadedAndGeneratedMedia([previous]).catch(() => undefined)
      }
    } catch {
      // The old frame stays in place; the next change tries again.
    }
  }

  /** Aborts any build in flight for `threadId` (thread reset or delete). */
  const abortPrevizRuns = useCallback(
    (threadId: string) => {
      buildRun.reset(threadId)
      snapshotRun.reset()
    },
    [buildRun, snapshotRun]
  )

  return {
    abortPrevizRuns,
    buildPreviz,
    duplicatePrevizSetPiece,
    reblockPreviz,
    redoPreviz,
    removePrevizSetPiece,
    resetPrevizWorld,
    retryPrevizAsset,
    savePrevizSnapshot,
    setPrevizBlockingCamera,
    setPrevizHighFidelity,
    setPrevizObjectHidden,
    setPrevizUseInBursts,
    showAllPrevizObjects,
    transformPrevizObject,
    undoPreviz,
  }
}
