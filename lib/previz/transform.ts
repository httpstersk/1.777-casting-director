import type {
  PrevizCamera,
  PrevizEdit,
  PrevizTransform,
  PrevizVec3,
} from "@/lib/pipeline/types"

/** How an object may be stretched. A camera has no size. */
export type PrevizScaleMode = "free" | "none" | "uniform"

export const MIN_SCALE = 0.1
export const MAX_SCALE = 8
const MAX_POSITION = 100
const MAX_ELEVATION = 20

const RAD_TO_DEG = 180 / Math.PI
const DEG_TO_RAD = Math.PI / 180

export function vec3(x: number, y: number, z: number): PrevizVec3 {
  return { x, y, z }
}

export function identityTransform(): PrevizTransform {
  return {
    position: vec3(0, 0, 0),
    rotation: vec3(0, 0, 0),
    scale: vec3(1, 1, 1),
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min))
}

/** Wraps degrees to `(-180, 180]`. */
export function wrapDegrees(value: number): number {
  const wrapped = ((((value + 180) % 360) + 360) % 360) - 180
  return wrapped === -180 ? 180 : wrapped
}

/**
 * Picks the scale axis the user moved furthest from `previous` and applies it
 * to all three, so a uniform object keeps its proportions.
 */
function toUniformScale(next: PrevizVec3, previous: PrevizVec3): PrevizVec3 {
  const deltas = [
    ["x", Math.abs(next.x - previous.x)],
    ["y", Math.abs(next.y - previous.y)],
    ["z", Math.abs(next.z - previous.z)],
  ] as const
  const [axis] = deltas.reduce((best, item) =>
    item[1] > best[1] ? item : best
  )
  const value = clamp(next[axis], MIN_SCALE, MAX_SCALE)
  return vec3(value, value, value)
}

function sanitizeScale(
  next: PrevizVec3,
  mode: PrevizScaleMode,
  previous: PrevizVec3
): PrevizVec3 {
  if (mode === "none") return vec3(1, 1, 1)
  if (mode === "uniform") return toUniformScale(next, previous)
  return vec3(
    clamp(next.x, MIN_SCALE, MAX_SCALE),
    clamp(next.y, MIN_SCALE, MAX_SCALE),
    clamp(next.z, MIN_SCALE, MAX_SCALE)
  )
}

/**
 * Makes a transform safe to store and draw: positions stay inside the world,
 * angles wrap, and scale stays in range and follows the object's scale mode.
 * `previous` is the scale before the change, used to tell which handle moved.
 */
export function sanitizeTransform(
  next: PrevizTransform,
  mode: PrevizScaleMode,
  previous: PrevizTransform
): PrevizTransform {
  const isCamera = mode === "none"
  const minY = isCamera ? -MAX_POSITION : 0
  const maxY = isCamera ? MAX_POSITION : MAX_ELEVATION

  const scale = sanitizeScale(next.scale, mode, previous.scale)

  return {
    position: vec3(
      clamp(next.position.x, -MAX_POSITION, MAX_POSITION),
      clamp(next.position.y, minY, maxY),
      clamp(next.position.z, -MAX_POSITION, MAX_POSITION)
    ),
    rotation: vec3(
      wrapDegrees(next.rotation.x),
      wrapDegrees(next.rotation.y),
      wrapDegrees(next.rotation.z)
    ),
    scale,
  }
}

function vecEqual(a: PrevizVec3, b: PrevizVec3, epsilon: number): boolean {
  return (
    Math.abs(a.x - b.x) <= epsilon &&
    Math.abs(a.y - b.y) <= epsilon &&
    Math.abs(a.z - b.z) <= epsilon
  )
}

export function transformsEqual(
  a: PrevizTransform,
  b: PrevizTransform,
  epsilon = 1e-5
): boolean {
  return (
    vecEqual(a.position, b.position, epsilon) &&
    vecEqual(a.rotation, b.rotation, epsilon) &&
    vecEqual(a.scale, b.scale, epsilon)
  )
}

/** Same pose with its position moved onto the floor. */
export function dropToFloor(transform: PrevizTransform): PrevizTransform {
  return { ...transform, position: { ...transform.position, y: 0 } }
}

/**
 * Converts an edit saved before objects could move on every axis
 * (`{ scale, x, yaw, z }`) to a full transform. Current edits pass through
 * and anything unrecognisable is dropped.
 */
export function upgradeEdit(raw: unknown): PrevizEdit | null {
  if (!raw || typeof raw !== "object") return null
  const edit = raw as Record<string, unknown>
  if (edit.position && edit.rotation && edit.scale) {
    return raw as PrevizEdit
  }
  const { scale, x, yaw, z } = edit
  if (
    typeof x !== "number" ||
    typeof z !== "number" ||
    typeof yaw !== "number" ||
    typeof scale !== "number"
  ) {
    return null
  }
  return {
    position: vec3(x, 0, z),
    rotation: vec3(0, yaw, 0),
    scale: vec3(scale, scale, scale),
  }
}

/** The pose of a camera as an object: it looks along its own `-z`, with no roll. */
export function cameraToTransform(camera: PrevizCamera): PrevizTransform {
  const dx = camera.target.x - camera.position.x
  const dy = camera.target.y - camera.position.y
  const dz = camera.target.z - camera.position.z
  const length = Math.hypot(dx, dy, dz)
  const yaw = length > 0 ? Math.atan2(-dx, -dz) * RAD_TO_DEG : 0
  const pitch =
    length > 0 ? Math.asin(clamp(dy / length, -1, 1)) * RAD_TO_DEG : 0
  return {
    position: { ...camera.position },
    rotation: vec3(pitch, yaw, 0),
    scale: vec3(1, 1, 1),
  }
}

/**
 * Turns a moved camera object back into a camera. The target keeps its old
 * distance, so the camera can be turned without changing how far it looks.
 */
export function transformToCamera(
  transform: PrevizTransform,
  previous: PrevizCamera
): PrevizCamera {
  const distance = Math.max(
    1,
    Math.hypot(
      previous.target.x - previous.position.x,
      previous.target.y - previous.position.y,
      previous.target.z - previous.position.z
    )
  )
  const pitch = transform.rotation.x * DEG_TO_RAD
  const yaw = transform.rotation.y * DEG_TO_RAD
  const { position } = transform
  return {
    fov: previous.fov,
    position: { ...position },
    target: vec3(
      position.x - Math.cos(pitch) * Math.sin(yaw) * distance,
      position.y + Math.sin(pitch) * distance,
      position.z - Math.cos(pitch) * Math.cos(yaw) * distance
    ),
  }
}
