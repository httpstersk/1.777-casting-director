import type { WorldState } from "@/lib/pipeline/types"

/** A World run that has not started. */
export const EMPTY_WORLD: WorldState = {
  buildRefined: false,
  idempotencyKey: null,
  poseOperationId: null,
  roundOneOperationId: null,
  roundTwoOperationId: null,
  sceneStillUrl: null,
  sourceCamera: null,
  splatOperationId: null,
  status: "idle",
  views: [],
  viewRound: 1,
}

/** A fresh key for one Atlas submission. Saved before the request, so a retry returns the same operation. */
export function createIdempotencyKey(): string {
  return crypto.randomUUID().replaceAll("-", "")
}

/**
 * A world loaded from storage. The still edit is a single request that cannot
 * be resumed, so one cut off by a reload stops with Retry instead of
 * generating a second image on its own.
 */
export function interruptWorld(world: WorldState | null): WorldState | null {
  if (world?.status !== "editing") return world
  return {
    ...world,
    error: "Editing the still was interrupted.",
    errorKind: "operation",
    failedStatus: "editing",
    startedAt: undefined,
    status: "error",
  }
}

/** True while an Atlas stage is in flight (and will be resumed after a reload). */
export function isWorldRunning(world: WorldState | null): boolean {
  return (
    world?.status === "editing" ||
    world?.status === "posing" ||
    world?.status === "viewing" ||
    world?.status === "building"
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
