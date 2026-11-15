"use client"

import { getDefaultStore, useSetAtom } from "jotai"
import { useCallback } from "react"

import {
  deleteUploadedAndGeneratedMedia,
  fetchWorldCaption,
  fetchWorldStatus,
  startWorldStage,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  sceneBriefAtom,
  sceneStillImageAtom,
  worldAtom,
  worldMatchStillAtom,
  worldRefinedAtom,
} from "@/lib/atoms"
import {
  WORLD_MESH_POLL_INTERVAL_MS,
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
 * Manages `06B · World`: captions the scene still, poses it, has Atlas Chisel
 * render views of it, waits for the user's review, then builds the splat and,
 * on request, a mesh from it.
 *
 * Every submission saves its idempotency key and then its Atlas operation id
 * in `worldAtom` (and so in the thread), so the run survives a reload or a
 * thread switch: it resumes polling the saved operation and never submits a
 * paid task twice.
 */
export function useWorld() {
  const setWorld = useSetAtom(worldAtom)
  const setRefined = useSetAtom(worldRefinedAtom)
  const setMatchStill = useSetAtom(worldMatchStillAtom)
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
    { keepViews, keepSplat = false }: { keepSplat?: boolean; keepViews: boolean }
  ) {
    const urls = [
      ...(keepViews ? [] : (world?.views.map((view) => view.url) ?? [])),
      ...(!keepSplat && world?.splatUrl ? [world.splatUrl] : []),
      ...(world?.meshUrl ? [world.meshUrl] : []),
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

  /** Describes the scene still as a finished scene for Chisel. One request, so a reload stops here with Retry. */
  async function stepCaption(
    threadId: string,
    world: WorldState,
    signal: AbortSignal
  ) {
    const { brief, sceneStillUrl } = world
    if (!sceneStillUrl) {
      throw new WorldStageFailure(
        "The caption request was lost.",
        "operation"
      )
    }
    let prompt: string
    try {
      prompt = await fetchWorldCaption({ brief, sceneStillUrl }, signal)
    } catch (error) {
      if (signal.aborted) throw error
      throw new WorldStageFailure(
        getErrorMessage(error, "Captioning the scene still failed."),
        "operation"
      )
    }
    patchWorld(threadId, (current) => ({
      ...current,
      prompt,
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
      const { idempotencyKey, sceneStillUrl } = world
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
    }))
  }

  async function stepViews(
    threadId: string,
    world: WorldState,
    signal: AbortSignal
  ) {
    const { matchStill, poseOperationId, prompt } = world
    let operationId = world.viewsOperationId

    if (!operationId) {
      const { idempotencyKey } = world
      if (!idempotencyKey || !poseOperationId || !prompt) {
        throw new WorldStageFailure("The views request was lost.", "operation")
      }
      operationId = await submit(() =>
        startWorldStage(
          {
            idempotencyKey,
            matchStill,
            poseOperationId,
            prompt,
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
        viewsOperationId: savedId,
      }))
    }

    const done = await pollOperation(
      { operationId, stage: "views", threadId },
      WORLD_POLL_INTERVAL_MS,
      signal
    )
    if (done.stage !== "views") return
    const views = done.views.map((view) => ({ ...view, isExcluded: false }))

    patchWorld(threadId, (current) => ({
      ...current,
      idempotencyKey: null,
      startedAt: undefined,
      status: "review",
      views,
    }))
  }

  async function stepSplats(
    threadId: string,
    world: WorldState,
    signal: AbortSignal
  ) {
    let operationId = world.splatOperationId
    if (!operationId) {
      const { idempotencyKey, viewsOperationId } = world
      if (!idempotencyKey || !viewsOperationId) {
        throw new WorldStageFailure("The build request was lost.", "operation")
      }
      operationId = await submit(() =>
        startWorldStage(
          {
            excludedViewIds: world.views
              .filter((view) => view.isExcluded)
              .map((view) => view.id),
            idempotencyKey,
            refine: world.buildRefined,
            stage: "splats",
            threadId,
            viewsOperationId,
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

  async function stepMesh(
    threadId: string,
    world: WorldState,
    signal: AbortSignal
  ) {
    let operationId = world.meshOperationId
    if (!operationId) {
      const { idempotencyKey, splatOperationId } = world
      if (!idempotencyKey || !splatOperationId) {
        throw new WorldStageFailure("The mesh request was lost.", "operation")
      }
      operationId = await submit(() =>
        startWorldStage(
          { idempotencyKey, splatOperationId, stage: "mesh", threadId },
          signal
        )
      )
      const savedId = operationId
      patchWorld(threadId, (current) => ({
        ...current,
        idempotencyKey: null,
        meshOperationId: savedId,
      }))
    }

    const done = await pollOperation(
      { operationId, stage: "mesh", threadId },
      WORLD_MESH_POLL_INTERVAL_MS,
      signal
    )
    if (done.stage !== "mesh") return
    patchWorld(threadId, (current) => ({
      ...current,
      meshUrl: done.meshUrl,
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
        if (world.status === "captioning") {
          await stepCaption(threadId, world, signal)
        } else if (world.status === "posing") {
          await stepPose(threadId, world, signal)
        } else if (world.status === "viewing") {
          await stepViews(threadId, world, signal)
        } else if (world.status === "building") {
          await stepSplats(threadId, world, signal)
        } else if (world.status === "meshing") {
          await stepMesh(threadId, world, signal)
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
          world.status === "captioning" ||
          world.status === "posing" ||
          world.status === "viewing" ||
          world.status === "building" ||
          world.status === "meshing"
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

  /** Captions the scene still, poses it, and has Atlas Chisel render views to review. */
  function generateWorldViews() {
    const store = getDefaultStore()
    const sceneStill = store.get(sceneStillImageAtom)
    const existing = store.get(worldAtom)
    if (!sceneStill || isWorldRunning(existing)) return

    deleteWorldMedia(existing, { keepViews: false })
    setWorld({
      ...EMPTY_WORLD,
      brief: store.get(sceneBriefAtom).trim() || undefined,
      buildRefined: store.get(worldRefinedAtom),
      idempotencyKey: createIdempotencyKey(),
      matchStill: store.get(worldMatchStillAtom),
      sceneStillUrl: sceneStill,
      startedAt: Date.now(),
      status: "captioning",
    })
    resumeWorld()
  }

  /** Builds the splat from the views the user kept. */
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
      meshOperationId: null,
      meshUrl: undefined,
      splatOperationId: null,
      splatUrl: undefined,
      startedAt: Date.now(),
      status: "building",
    })
    resumeWorld()
  }

  /** Turns the built splat into a mesh. The splat stays in place. */
  function buildWorldMesh() {
    const world = getDefaultStore().get(worldAtom)
    if (world?.status !== "done" || !world.splatOperationId) return

    deleteWorldMedia(
      { ...world, splatUrl: undefined },
      { keepSplat: true, keepViews: true }
    )
    setWorld({
      ...world,
      error: undefined,
      errorKind: undefined,
      failedStatus: undefined,
      idempotencyKey: createIdempotencyKey(),
      meshOperationId: null,
      meshUrl: undefined,
      startedAt: Date.now(),
      status: "meshing",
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
      if (world.failedStatus === "viewing") clear.viewsOperationId = null
      if (world.failedStatus === "meshing") clear.meshOperationId = null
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

  /** Turns sending the scene still to Chisel as a style reference on or off for the next run. */
  function setWorldMatchStill(match: boolean) {
    setMatchStill(match)
  }

  /** Chooses between the Draft (default) and Refined splat for the next build. */
  function setWorldRefined(refined: boolean) {
    setRefined(refined)
  }

  /** Stops polling locally (thread switch or reset). The Atlas task keeps running and resumes with the thread. */
  const cancelWorld = useCallback(() => run.reset(), [run])

  return {
    buildWorld,
    buildWorldMesh,
    cancelWorld,
    generateWorldViews,
    resumeWorld,
    retryWorld,
    setWorldMatchStill,
    setWorldRefined,
    setWorldViewExcluded,
  }
}
