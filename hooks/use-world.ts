"use client"

import { getDefaultStore, useSetAtom } from "jotai"
import { useCallback } from "react"

import {
  deleteUploadedAndGeneratedMedia,
  editWorldStill,
  fetchWorldStatus,
  startWorldStage,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  imageModelAtom,
  sceneBriefAtom,
  sceneStillImageAtom,
  worldAtom,
  worldEditStillAtom,
  worldRefinedAtom,
} from "@/lib/atoms"
import {
  WORLD_POLL_INTERVAL_MS,
  WORLD_REFINED_POLL_INTERVAL_MS,
} from "@/lib/pipeline/constants"
import type { WorldState, WorldStatusResponse } from "@/lib/pipeline/types"
import { useAbortableRun, writeIfActiveThread } from "@/lib/runs"
import { getErrorMessage } from "@/lib/utils"
import {
  createIdempotencyKey,
  EMPTY_WORLD,
  isWorldRunning,
} from "@/lib/world/state"

/** Consecutive failed status checks tolerated before the run stops with an error. */
const MAX_POLL_FAILURES = 5

/** A stage failed after Atlas answered (`operation`), or the call itself broke (`request`). */
class WorldStageFailure extends Error {
  readonly kind: "operation" | "request"

  constructor(message: string, kind: "operation" | "request") {
    super(message)
    this.kind = kind
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason)
      return
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener("abort", onAbort, { once: true })
  })
}

type DoneStatus = Exclude<WorldStatusResponse, { status: "error" | "running" }>

/**
 * Manages `06B · World`: poses the scene still, has Atlas invent views, waits
 * for the user's review, then builds the splat.
 *
 * Every submission saves its idempotency key and then its Atlas operation id
 * in `worldAtom` (and so in the thread), so the run survives a reload or a
 * thread switch: it resumes polling the saved operation and never submits a
 * paid task twice.
 */
export function useWorld() {
  const setWorld = useSetAtom(worldAtom)
  const setRefined = useSetAtom(worldRefinedAtom)
  const setEditStill = useSetAtom(worldEditStillAtom)
  const run = useAbortableRun()

  /** Applies `update` to the active thread's world, if it still belongs to `threadId`. */
  function patchWorld(
    threadId: string,
    update: (world: WorldState) => WorldState
  ) {
    writeIfActiveThread(threadId, () =>
      setWorld((prev) => (prev ? update(prev) : prev))
    )
  }

  /** Deletes the files of a world that is being replaced. A rebuild keeps the reviewed views. */
  function deleteWorldMedia(
    world: WorldState | null,
    { keepViews }: { keepViews: boolean }
  ) {
    const urls = [
      ...(keepViews ? [] : (world?.views.map((view) => view.url) ?? [])),
      ...(!keepViews && world?.editedStillUrl ? [world.editedStillUrl] : []),
      ...(world?.splatUrl ? [world.splatUrl] : []),
    ]
    if (urls.length === 0) return
    void deleteUploadedAndGeneratedMedia(urls).catch(() => undefined)
  }

  async function pollOperation(
    payload: Parameters<typeof fetchWorldStatus>[0],
    pollIntervalMs: number,
    signal: AbortSignal
  ): Promise<DoneStatus> {
    let failures = 0
    for (;;) {
      try {
        const status = await fetchWorldStatus(payload, signal)
        failures = 0
        if (status.status === "error") {
          throw new WorldStageFailure(status.error, "operation")
        }
        if (status.status === "done") return status
      } catch (error) {
        if (signal.aborted || error instanceof WorldStageFailure) throw error
        failures += 1
        if (failures >= MAX_POLL_FAILURES) {
          throw new WorldStageFailure(
            getErrorMessage(error, "Checking the world status failed."),
            "request"
          )
        }
      }
      await sleep(pollIntervalMs, signal)
    }
  }

  /** Submits a stage, saving its operation id the moment the server answers. */
  async function submit(start: () => Promise<string>): Promise<string> {
    try {
      return await start()
    } catch (error) {
      throw new WorldStageFailure(
        getErrorMessage(error, "Starting the world stage failed."),
        "request"
      )
    }
  }

  /** Paints the brief's objects into the scene still. One request, so a reload stops here with Retry. */
  async function stepEdit(
    threadId: string,
    world: WorldState,
    signal: AbortSignal
  ) {
    const { prompt, sceneStillUrl } = world
    if (!prompt || !sceneStillUrl) {
      throw new WorldStageFailure(
        "The still edit request was lost.",
        "operation"
      )
    }
    let editedStillUrl: string
    try {
      editedStillUrl = await editWorldStill(
        {
          brief: prompt,
          imageModel: getDefaultStore().get(imageModelAtom),
          sceneStillUrl,
          threadId,
        },
        signal
      )
    } catch (error) {
      if (signal.aborted) throw error
      throw new WorldStageFailure(
        getErrorMessage(error, "Editing the scene still failed."),
        "operation"
      )
    }
    patchWorld(threadId, (current) => ({
      ...current,
      editedStillUrl,
      startedAt: Date.now(),
      status: "posing",
    }))
  }

  async function stepPose(
    threadId: string,
    world: WorldState,
    signal: AbortSignal
  ) {
    let operationId = world.poseOperationId
    if (!operationId) {
      const { idempotencyKey } = world
      const sceneStillUrl = world.editedStillUrl ?? world.sceneStillUrl
      if (!idempotencyKey || !sceneStillUrl) {
        throw new WorldStageFailure("The pose request was lost.", "operation")
      }
      operationId = await submit(() =>
        startWorldStage(
          {
            idempotencyKey,
            sceneStillDataUri: sceneStillUrl,
            stage: "pose",
            threadId,
          },
          signal
        )
      )
      const savedId = operationId
      patchWorld(threadId, (current) => ({
        ...current,
        idempotencyKey: null,
        poseOperationId: savedId,
      }))
    }

    const done = await pollOperation(
      { operationId, stage: "pose", threadId },
      WORLD_POLL_INTERVAL_MS,
      signal
    )
    if (done.stage !== "pose") return
    patchWorld(threadId, (current) => ({
      ...current,
      idempotencyKey: createIdempotencyKey(),
      sourceCamera: done.sourceCamera,
      startedAt: Date.now(),
      status: "viewing",
      viewRound: 1,
    }))
  }

  async function stepViews(
    threadId: string,
    world: WorldState,
    signal: AbortSignal
  ) {
    const round = world.viewRound
    const { poseOperationId, roundOneOperationId } = world
    let operationId =
      round === 1 ? roundOneOperationId : world.roundTwoOperationId

    if (!operationId) {
      const { idempotencyKey } = world
      if (!idempotencyKey || !poseOperationId) {
        throw new WorldStageFailure("The views request was lost.", "operation")
      }
      operationId = await submit(() =>
        startWorldStage(
          {
            idempotencyKey,
            poseOperationId,
            prompt: round === 1 ? world.prompt : undefined,
            round,
            roundOneOperationId:
              round === 2 ? (roundOneOperationId ?? undefined) : undefined,
            stage: "views",
            threadId,
          },
          signal
        )
      )
      const savedId = operationId
      patchWorld(threadId, (current) => ({
        ...current,
        idempotencyKey: null,
        ...(round === 1
          ? { roundOneOperationId: savedId }
          : { roundTwoOperationId: savedId }),
      }))
    }

    const done = await pollOperation(
      { operationId, round, stage: "views", threadId },
      WORLD_POLL_INTERVAL_MS,
      signal
    )
    if (done.stage !== "views") return
    const views = done.views.map((view) => ({ ...view, isExcluded: false }))

    patchWorld(threadId, (current) =>
      round === 1
        ? {
            ...current,
            idempotencyKey: createIdempotencyKey(),
            startedAt: Date.now(),
            viewRound: 2,
            views,
          }
        : {
            ...current,
            idempotencyKey: null,
            startedAt: undefined,
            status: "review",
            views: [
              ...current.views.filter((view) => view.round === 1),
              ...views,
            ],
          }
    )
  }

  async function stepSplats(
    threadId: string,
    world: WorldState,
    signal: AbortSignal
  ) {
    let operationId = world.splatOperationId
    if (!operationId) {
      const { idempotencyKey, poseOperationId } = world
      const { roundOneOperationId, roundTwoOperationId } = world
      if (
        !idempotencyKey ||
        !poseOperationId ||
        !roundOneOperationId ||
        !roundTwoOperationId
      ) {
        throw new WorldStageFailure("The build request was lost.", "operation")
      }
      operationId = await submit(() =>
        startWorldStage(
          {
            excludedViewIds: world.views
              .filter((view) => view.isExcluded)
              .map((view) => view.id),
            idempotencyKey,
            poseOperationId,
            refine: world.buildRefined,
            roundOneOperationId,
            roundTwoOperationId,
            stage: "splats",
            threadId,
          },
          signal
        )
      )
      const savedId = operationId
      patchWorld(threadId, (current) => ({
        ...current,
        idempotencyKey: null,
        splatOperationId: savedId,
      }))
    }

    const done = await pollOperation(
      { operationId, stage: "splats", threadId },
      world.buildRefined
        ? WORLD_REFINED_POLL_INTERVAL_MS
        : WORLD_POLL_INTERVAL_MS,
      signal
    )
    if (done.stage !== "splats") return
    patchWorld(threadId, (current) => ({
      ...current,
      splatUrl: done.splatUrl,
      startedAt: undefined,
      status: "done",
    }))
  }

  /** Runs the saved world forward, stage by stage, until it needs the user or finishes. */
  async function drive(threadId: string, signal: AbortSignal): Promise<void> {
    const store = getDefaultStore()
    for (;;) {
      if (signal.aborted || store.get(activeThreadIdAtom) !== threadId) return
      const world = store.get(worldAtom)
      if (!world) return

      try {
        if (world.status === "editing") await stepEdit(threadId, world, signal)
        else if (world.status === "posing") {
          await stepPose(threadId, world, signal)
        } else if (world.status === "viewing") {
          await stepViews(threadId, world, signal)
        } else if (world.status === "building") {
          await stepSplats(threadId, world, signal)
        } else return
      } catch (error) {
        if (signal.aborted) return
        const failure =
          error instanceof WorldStageFailure
            ? error
            : new WorldStageFailure(
                getErrorMessage(error, "The world stage failed."),
                "request"
              )
        const failedStatus =
          world.status === "editing" ||
          world.status === "posing" ||
          world.status === "viewing" ||
          world.status === "building"
            ? world.status
            : undefined
        patchWorld(threadId, (current) => ({
          ...current,
          error: failure.message,
          errorKind: failure.kind,
          failedStatus,
          startedAt: undefined,
          status: "error",
        }))
        return
      }
    }
  }

  /** Starts, or after a reload or thread switch resumes, the run loop for the active thread. */
  function resumeWorld() {
    const store = getDefaultStore()
    const threadId = store.get(activeThreadIdAtom)
    if (!isWorldRunning(store.get(worldAtom))) return
    const controller = run.start()
    void drive(threadId, controller.signal)
  }

  /** Poses the scene still and has Atlas invent views to review. */
  function generateWorldViews() {
    const store = getDefaultStore()
    const sceneStill = store.get(sceneStillImageAtom)
    const existing = store.get(worldAtom)
    if (!sceneStill || isWorldRunning(existing)) return

    deleteWorldMedia(existing, { keepViews: false })
    const prompt = store.get(sceneBriefAtom).trim() || undefined
    setWorld({
      ...EMPTY_WORLD,
      buildRefined: store.get(worldRefinedAtom),
      idempotencyKey: createIdempotencyKey(),
      prompt,
      sceneStillUrl: sceneStill,
      startedAt: Date.now(),
      status: prompt && store.get(worldEditStillAtom) ? "editing" : "posing",
    })
    resumeWorld()
  }

  /** Builds the splat from the still and the views the user kept. */
  function buildWorld() {
    const store = getDefaultStore()
    const world = store.get(worldAtom)
    if (!world || (world.status !== "review" && world.status !== "done")) return
    if (world.views.every((view) => view.isExcluded)) return

    deleteWorldMedia(world, { keepViews: true })
    setWorld({
      ...world,
      buildRefined: store.get(worldRefinedAtom),
      error: undefined,
      errorKind: undefined,
      failedStatus: undefined,
      idempotencyKey: createIdempotencyKey(),
      splatOperationId: null,
      splatUrl: undefined,
      startedAt: Date.now(),
      status: "building",
    })
    resumeWorld()
  }

  /** Retries the stage that failed. A task Atlas rejected is resubmitted; a broken call resumes the saved one. */
  function retryWorld() {
    const world = getDefaultStore().get(worldAtom)
    if (world?.status !== "error" || !world.failedStatus) return

    const resubmit = world.errorKind === "operation"
    const clear: Partial<WorldState> = {}
    if (resubmit) {
      clear.idempotencyKey = createIdempotencyKey()
      if (world.failedStatus === "posing") clear.poseOperationId = null
      if (world.failedStatus === "building") clear.splatOperationId = null
      if (world.failedStatus === "viewing") {
        if (world.viewRound === 1) clear.roundOneOperationId = null
        else clear.roundTwoOperationId = null
      }
    }
    setWorld({
      ...world,
      ...clear,
      error: undefined,
      errorKind: undefined,
      failedStatus: undefined,
      startedAt: Date.now(),
      status: world.failedStatus,
    })
    resumeWorld()
  }

  /** Drops a view from the splat, or brings it back. Only possible while reviewing. */
  function setWorldViewExcluded(viewId: string, isExcluded: boolean) {
    setWorld((prev) =>
      prev && prev.status === "review"
        ? {
            ...prev,
            views: prev.views.map((view) =>
              view.id === viewId ? { ...view, isExcluded } : view
            ),
          }
        : prev
    )
  }

  /** Turns painting the brief's objects into the still on or off for the next run. */
  function setWorldEditStill(edit: boolean) {
    setEditStill(edit)
  }

  /** Chooses between the Draft (default) and Refined splat for the next build. */
  function setWorldRefined(refined: boolean) {
    setRefined(refined)
  }

  /** Stops polling locally (thread switch or reset). The Atlas task keeps running and resumes with the thread. */
  const cancelWorld = useCallback(() => run.reset(), [run])

  return {
    buildWorld,
    cancelWorld,
    generateWorldViews,
    resumeWorld,
    retryWorld,
    setWorldEditStill,
    setWorldRefined,
    setWorldViewExcluded,
  }
}
