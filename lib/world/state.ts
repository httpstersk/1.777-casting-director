import type { WorldState } from "@/lib/pipeline/types"

/** A World run that has not started. */
export const EMPTY_WORLD: WorldState = {
  buildRefined: false,
  idempotencyKey: null,
  matchStill: true,
  meshOperationId: null,
  poseOperationId: null,
  sceneStillUrl: null,
  sourceCamera: null,
  splatOperationId: null,
  status: "idle",
  views: [],
  viewsOperationId: null,
}

/** A fresh key for one Atlas submission. Saved before the request, so a retry returns the same operation. */
export function createIdempotencyKey(): string {
  return crypto.randomUUID().replaceAll("-", "")
}

/**
 * A world loaded from storage. The caption is a single request that cannot be
 * resumed, so one cut off by a reload stops with Retry instead of running a
 * second time on its own.
 */
export function interruptWorld(world: WorldState | null): WorldState | null {
  if (world?.status !== "captioning") return world
  return {
    ...world,
    error: "Captioning the still was interrupted.",
    errorKind: "operation",
    failedStatus: "captioning",
    startedAt: undefined,
    status: "error",
  }
}

/**
 * Brings a world saved before Chisel (two rounds of `atlasGenerate` views and
 * a painted still) to the current shape. A finished one keeps its splat. Any
 * other has no operation that fits the new flow, so it goes back to idle and
 * keeps only its files, which the next run deletes.
 */
export function upgradeWorld(
  saved: WorldState | null | undefined
): WorldState | null {
  if (!saved) return null
  const legacy = saved as WorldState & {
    editedStillUrl?: string
    viewRound?: number
  }
  if (legacy.viewRound === undefined && "viewsOperationId" in saved) {
    return saved
  }

  const views = saved.views.map((view, index) => ({
    id: `v${index}`,
    isExcluded: view.isExcluded,
    url: view.url,
  }))
  const base: WorldState = {
    ...EMPTY_WORLD,
    buildRefined: saved.buildRefined,
    sceneStillUrl: saved.sceneStillUrl,
    splatUrl: saved.splatUrl,
    views,
  }
  if (saved.status === "done" && saved.splatUrl && saved.sourceCamera) {
    return {
      ...base,
      poseOperationId: saved.poseOperationId,
      prompt: saved.prompt,
      sourceCamera: saved.sourceCamera,
      splatOperationId: saved.splatOperationId,
      status: "done",
    }
  }
  return base
}

/** True while an Atlas stage is in flight (and will be resumed after a reload). */
export function isWorldRunning(world: WorldState | null): boolean {
  return (
    world?.status === "building" ||
    world?.status === "captioning" ||
    world?.status === "meshing" ||
    world?.status === "posing" ||
    world?.status === "viewing"
  )
}

/**
 * True when the world was made from a different scene still than the current
 * one. A data URI that has since been saved as a local file counts as the same still.
 */
export function isWorldStale(
  world: WorldState | null,
  sceneStillUrl: string | null
): boolean {
  if (!world?.sceneStillUrl || !sceneStillUrl) return false
  if (world.sceneStillUrl === sceneStillUrl) return false
  return (
    world.sceneStillUrl.startsWith("/generated/") &&
    sceneStillUrl.startsWith("/generated/")
  )
}
