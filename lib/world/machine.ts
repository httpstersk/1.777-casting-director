import type { WorldState, WorldStatus } from "@/lib/pipeline/types"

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

/** Every World status, in the order a run normally moves through them. */
export const WORLD_STATUSES = [
  "idle",
  "captioning",
  "posing",
  "viewing",
  "review",
  "building",
  "meshing",
  "done",
  "error",
] as const satisfies readonly WorldStatus[]

/** Statuses where an Atlas stage is in flight and will be resumed after a reload. */
export const WORLD_RUNNING_STATUSES = [
  "captioning",
  "posing",
  "viewing",
  "building",
  "meshing",
] as const satisfies readonly WorldStatus[]

/** A status a failed run can name as the stage to retry. */
export type WorldRunningStatus = (typeof WORLD_RUNNING_STATUSES)[number]

/**
 * Which status a World may move to next.
 *
 * `error` goes back to the failed stage (retry), to `captioning` (start
 * over), or to `done` (dismiss a mesh failure; the splat is still there).
 */
export const WORLD_TRANSITIONS = {
  building: ["done", "error"],
  captioning: ["posing", "error"],
  done: ["captioning", "building", "meshing"],
  error: ["captioning", "posing", "viewing", "building", "meshing", "done"],
  idle: ["captioning"],
  meshing: ["done", "error"],
  posing: ["viewing", "error"],
  review: ["captioning", "building"],
  viewing: ["review", "error"],
} as const satisfies Record<WorldStatus, readonly WorldStatus[]>

/** True when a World may move from `from` to `to`. */
export function canWorldTransition(from: WorldStatus, to: WorldStatus): boolean {
  return (WORLD_TRANSITIONS[from] as readonly WorldStatus[]).includes(to)
}

/** True while an Atlas stage is in flight (and will be resumed after a reload). */
export function isWorldRunning(world: WorldState | null): boolean {
  return world
    ? WORLD_RUNNING_STATUSES.some((status) => status === world.status)
    : false
}

/** True for a status that names a stage a failed run can retry. */
export function isWorldRunningStatus(
  status: WorldStatus | undefined
): status is WorldRunningStatus {
  return WORLD_RUNNING_STATUSES.some((running) => running === status)
}

const NO_ERROR = {
  error: undefined,
  errorKind: undefined,
  failedStatus: undefined,
} as const

/** Applies a move only if the table allows it, otherwise returns the world unchanged. */
function move(
  world: WorldState,
  status: WorldStatus,
  patch: Partial<WorldState>
): WorldState {
  return canWorldTransition(world.status, status)
    ? { ...world, ...patch, status }
    : world
}

/** Input to start a fresh run from a scene still. */
export interface StartWorldInput {
  brief: string | undefined
  buildRefined: boolean
  idempotencyKey: string
  matchStill: boolean
  now: number
  sceneStillUrl: string
}

/**
 * A fresh run, captioning the scene still. Allowed from idle, review, done,
 * and error (start over). Returns `null` while a stage is in flight.
 */
export function startWorld(
  existing: WorldState | null,
  input: StartWorldInput
): WorldState | null {
  if (isWorldRunning(existing)) return null
  return {
    ...EMPTY_WORLD,
    brief: input.brief,
    buildRefined: input.buildRefined,
    idempotencyKey: input.idempotencyKey,
    matchStill: input.matchStill,
    sceneStillUrl: input.sceneStillUrl,
    startedAt: input.now,
    status: "captioning",
  }
}

/** True when a build can start: reviewing or done, with at least one view kept. */
export function canBuildWorld(world: WorldState | null): boolean {
  return (
    !!world &&
    (world.status === "review" || world.status === "done") &&
    world.views.some((view) => !view.isExcluded)
  )
}

/** Builds the splat from the kept views, replacing any splat and mesh. `null` if not allowed. */
export function startWorldBuild(
  world: WorldState | null,
  input: { buildRefined: boolean; idempotencyKey: string; now: number }
): WorldState | null {
  if (!world || !canBuildWorld(world)) return null
  return move(world, "building", {
    ...NO_ERROR,
    buildRefined: input.buildRefined,
    idempotencyKey: input.idempotencyKey,
    meshOperationId: null,
    meshUrl: undefined,
    splatOperationId: null,
    splatUrl: undefined,
    startedAt: input.now,
  })
}

/** Turns the built splat into a mesh. The splat stays. `null` if not allowed. */
export function startWorldMesh(
  world: WorldState | null,
  input: { idempotencyKey: string; now: number }
): WorldState | null {
  if (world?.status !== "done" || !world.splatOperationId) return null
  return move(world, "meshing", {
    ...NO_ERROR,
    idempotencyKey: input.idempotencyKey,
    meshOperationId: null,
    meshUrl: undefined,
    startedAt: input.now,
  })
}

/** Stops a running stage with an error that remembers which stage to retry. */
export function failWorld(
  world: WorldState,
  failure: { kind: "operation" | "request"; message: string }
): WorldState {
  if (!isWorldRunningStatus(world.status)) return world
  return {
    ...world,
    error: failure.message,
    errorKind: failure.kind,
    failedStatus: world.status,
    startedAt: undefined,
    status: "error",
  }
}

/**
 * Retries the failed stage. A stage Atlas rejected (`operation`) is
 * resubmitted with a new key; a broken call (`request`) resumes the saved
 * operation. `null` if the world has no failed stage.
 */
export function retryWorldStage(
  world: WorldState | null,
  input: { idempotencyKey: string; now: number }
): WorldState | null {
  if (world?.status !== "error" || !isWorldRunningStatus(world.failedStatus)) {
    return null
  }
  const { failedStatus } = world
  const clear: Partial<WorldState> = {}
  if (world.errorKind === "operation") {
    clear.idempotencyKey = input.idempotencyKey
    if (failedStatus === "posing") clear.poseOperationId = null
    if (failedStatus === "viewing") clear.viewsOperationId = null
    if (failedStatus === "building") clear.splatOperationId = null
    if (failedStatus === "meshing") clear.meshOperationId = null
  }
  return move(world, failedStatus, {
    ...clear,
    ...NO_ERROR,
    startedAt: input.now,
  })
}

/** True when a mesh failed but the finished splat is still there to show. */
export function hasMeshFailureWithSplat(world: WorldState | null): boolean {
  return (
    world?.status === "error" &&
    world.failedStatus === "meshing" &&
    !!world.splatUrl &&
    !!world.sourceCamera
  )
}

/** Puts a world whose mesh failed back to `done`, keeping the splat. `null` if it does not apply. */
export function dismissMeshFailure(world: WorldState | null): WorldState | null {
  if (!world || !hasMeshFailureWithSplat(world)) return null
  return move(world, "done", {
    ...NO_ERROR,
    meshOperationId: null,
    startedAt: undefined,
  })
}

/** The caption is back; pose next. */
export function captionDone(
  world: WorldState,
  input: { now: number; prompt: string }
): WorldState {
  return world.status === "captioning"
    ? move(world, "posing", { prompt: input.prompt, startedAt: input.now })
    : world
}

/** Atlas answered the pose; views next, under a new key. */
export function poseDone(
  world: WorldState,
  input: {
    idempotencyKey: string
    now: number
    sourceCamera: NonNullable<WorldState["sourceCamera"]>
  }
): WorldState {
  return world.status === "posing"
    ? move(world, "viewing", {
        idempotencyKey: input.idempotencyKey,
        sourceCamera: input.sourceCamera,
        startedAt: input.now,
      })
    : world
}

/** The views are back; the user reviews them. */
export function viewsDone(
  world: WorldState,
  views: WorldState["views"]
): WorldState {
  return world.status === "viewing"
    ? move(world, "review", {
        idempotencyKey: null,
        startedAt: undefined,
        views,
      })
    : world
}

/** The splat is built. */
export function splatDone(world: WorldState, splatUrl: string): WorldState {
  return world.status === "building"
    ? move(world, "done", { splatUrl, startedAt: undefined })
    : world
}

/** The mesh is built. */
export function meshDone(world: WorldState, meshUrl: string): WorldState {
  return world.status === "meshing"
    ? move(world, "done", { meshUrl, startedAt: undefined })
    : world
}
