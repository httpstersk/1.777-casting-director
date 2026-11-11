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
  previzAtom,
  previzHighFidelityAtom,
  previzSubjectsAtom,
  sceneBriefAtom,
  sceneStillImageAtom,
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
  PrevizState,
} from "@/lib/pipeline/types"
import { planPrevizAssets } from "@/lib/previz/layout"
import { useAbortableRun, writeIfActiveThread } from "@/lib/runs"
import { getErrorMessage, runWithConcurrency } from "@/lib/utils"

const EMPTY_PREVIZ: PrevizState = {
  assets: [],
  blockingCamera: null,
  edits: {},
  layout: null,
  status: "idle",
  useInBursts: true,
}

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
 * Writes go through `writeIfActiveThread` so a build that finishes after a
 * thread switch is dropped.
 */
export function usePreviz() {
  const setPreviz = useSetAtom(previzAtom)
  const setHighFidelity = useSetAtom(previzHighFidelityAtom)
  const buildRun = useAbortableRun()

  /** Applies `update` to the active thread's previz, if it still belongs to `threadId`. */
  function patchPreviz(
    threadId: string,
    update: (previz: PrevizState) => PrevizState
  ) {
    writeIfActiveThread(threadId, () =>
      setPreviz((prev) => (prev ? update(prev) : prev))
    )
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
    assetId: string,
    signal: AbortSignal
  ): Promise<void> {
    const asset = getDefaultStore()
      .get(previzAtom)
      ?.assets.find((item) => item.id === assetId)
    if (!asset) return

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
      patchAsset(threadId, assetId, {
        error: undefined,
        modelUrl,
        status: "ready",
      })
    } catch (error) {
      if (signal.aborted) return
      patchAsset(threadId, assetId, {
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
    const sceneStill = store.get(sceneStillImageAtom)
    const { subjects } = store.get(previzSubjectsAtom)
    if (!sceneStill) return "Upload a scene still first."

    try {
      const layout = await fetchPrevizLayout(
        {
          sceneBrief: store.get(sceneBriefAtom).trim() || undefined,
          sceneStillDataUri: sceneStill,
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
        blockingCamera: null,
        edits: {},
        layout,
      }))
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
    if (store.get(previzAtom)?.status === "generating") return

    const existing = store.get(previzAtom)
    if (missingSheets > 0) {
      setPreviz({
        ...(existing ?? EMPTY_PREVIZ),
        error: "Wait for every character sheet to finish, then build previz.",
        status: "error",
      })
      return
    }

    const controller = buildRun.start()
    const { assets, toBuild } = planPrevizAssets(
      existing?.assets ?? [],
      subjects,
      Date.now(),
      store.get(previzHighFidelityAtom)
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

    const [layoutError] = await Promise.all([
      needsLayout
        ? requestLayout(threadId, controller.signal)
        : Promise.resolve(null),
      runWithConcurrency(toBuild, PREVIZ_MODEL_CONCURRENCY, (assetId) =>
        buildAsset(threadId, assetId, controller.signal)
      ),
    ])
    if (controller.signal.aborted) return

    patchPreviz(threadId, (previz) => {
      const error =
        layoutError ?? (previz.layout ? undefined : "No layout was returned.")
      return { ...previz, error, status: error ? "error" : "done" }
    })
  }

  /** Has the layout agent place everything again, keeping every built mesh. */
  async function reblockPreviz(): Promise<void> {
    const store = getDefaultStore()
    const threadId = store.get(activeThreadIdAtom)
    const existing = store.get(previzAtom)
    if (!existing || existing.status === "generating") return

    const controller = buildRun.start()
    setPreviz({ ...existing, error: undefined, status: "generating" })

    const layoutError = await requestLayout(threadId, controller.signal)
    if (controller.signal.aborted) return

    patchPreviz(threadId, (previz) => ({
      ...previz,
      error: layoutError ?? undefined,
      status: previz.layout ? "done" : "error",
    }))
  }

  /** Builds the mesh of one failed character or prop again. */
  async function retryPrevizAsset(assetId: string): Promise<void> {
    const store = getDefaultStore()
    const threadId = store.get(activeThreadIdAtom)
    const previz = store.get(previzAtom)
    const asset = previz?.assets.find((item) => item.id === assetId)
    if (!previz || !asset || asset.status === "generating") return
    if (!store.get(previzHighFidelityAtom)) return

    const controller = buildRun.start()
    patchAsset(threadId, assetId, {
      error: undefined,
      startedAt: Date.now(),
      status: "generating",
    })
    patchPreviz(threadId, (current) => ({ ...current, status: "generating" }))

    await buildAsset(threadId, assetId, controller.signal)
    if (controller.signal.aborted) return
    patchPreviz(threadId, (current) => ({
      ...current,
      error: undefined,
      status: current.layout ? "done" : "error",
    }))
  }

  /** Sets, or with `null` clears, the user's move of one item. */
  function editPrevizItem(assetId: string, edit: PrevizEdit | null) {
    setPreviz((prev) => {
      if (!prev) return prev
      const edits = { ...prev.edits }
      if (edit) edits[assetId] = edit
      else delete edits[assetId]
      return { ...prev, edits }
    })
  }

  function resetPrevizEdits() {
    setPreviz((prev) => (prev ? { ...prev, edits: {} } : prev))
  }

  function setPrevizBlockingCamera(camera: PrevizCamera | null) {
    setPreviz((prev) => (prev ? { ...prev, blockingCamera: camera } : prev))
  }

  function setPrevizHighFidelity(highFidelity: boolean) {
    setHighFidelity(highFidelity)
  }

  function setPrevizUseInBursts(useInBursts: boolean) {
    setPreviz((prev) => (prev ? { ...prev, useInBursts } : prev))
  }

  /** Uploads a rendered blocking frame and swaps it in for the previous one, which is deleted. */
  async function savePrevizSnapshot(dataUri: string): Promise<void> {
    const threadId = getDefaultStore().get(activeThreadIdAtom)
    try {
      const { url } = await persistUploadedMedia({
        category: MediaCategory.Previz,
        dataUri,
        prefix: "previz-frame",
        threadId,
      })
      const previous = getDefaultStore().get(previzAtom)?.snapshotUrl
      patchPreviz(threadId, (previz) => ({ ...previz, snapshotUrl: url }))
      if (previous && previous !== url) {
        void deleteUploadedAndGeneratedMedia([previous]).catch(() => undefined)
      }
    } catch {
      // The old frame stays in place; the next change tries again.
    }
  }

  /** Aborts any build in flight (thread switch or reset). */
  const cancelPreviz = useCallback(() => buildRun.reset(), [buildRun])

  return {
    buildPreviz,
    cancelPreviz,
    editPrevizItem,
    reblockPreviz,
    resetPrevizEdits,
    retryPrevizAsset,
    savePrevizSnapshot,
    setPrevizBlockingCamera,
    setPrevizHighFidelity,
    setPrevizUseInBursts,
  }
}
