import {
  WORLD_AIM_DISTANCE_FRACTION,
  WORLD_CIRCLE_LOOK_BACK_ANGLES,
  WORLD_CIRCLE_PULL_BACK_FRACTION,
  WORLD_CIRCLE_STEP_IN_ANGLES,
  WORLD_CLOSE_UP_RATIO,
  WORLD_LOOK_BACK_DISTANCE_FRACTION,
  WORLD_LOOK_BACK_VIEW_COUNT,
  WORLD_RIG_BAND_COUNT,
  WORLD_RIG_FALLBACK_FREE_DISTANCE,
  WORLD_RIG_RANGE_PERCENTILE,
  WORLD_RIG_ROW_TRIM,
  WORLD_STEP_IN_DISTANCE_FRACTION,
  WORLD_STEP_IN_VIEW_COUNT,
} from "../constants"
import type { WorldSourceCamera } from "../types"
import type { DepthMap } from "./depth"

export type Vec3 = [number, number, number]
export type Quat = [number, number, number, number]
export type Mat3 = [Vec3, Vec3, Vec3]

/** Pinhole intrinsics in pixels. */
export interface Intrinsics {
  cx: number
  cy: number
  fx: number
  fy: number
  height: number
  width: number
}

/** A camera-to-world pose. `rdf` looks along +Z with +Y down, `rub` (the default) looks along -Z with +Y up. */
export interface SourceCamera {
  coordinateSystem?: "rdf" | "rub"
  intrinsics: Intrinsics
  position: Vec3
  quaternion: Quat
}

/** A camera to hand to Atlas, always in `rub`. */
export interface RigCamera {
  position: Vec3
  quaternion: Quat
}

/** Free distance to the first surface along one band of the source view. */
export interface RigBand {
  /** Horizontal angle from the view axis, positive to the right (radians). */
  azimuth: number
  /** Horizontal distance from the source camera to the first surface. */
  freeDistance: number
}

const UP: Vec3 = [0, 1, 0]

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

export function quatToMatrix([x, y, z, w]: Quat): Mat3 {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ]
}

function matrixToQuat(m: Mat3): Quat {
  const trace = m[0][0] + m[1][1] + m[2][2]
  let q: Quat
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2
    q = [
      (m[2][1] - m[1][2]) / s,
      (m[0][2] - m[2][0]) / s,
      (m[1][0] - m[0][1]) / s,
      s / 4,
    ]
  } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2
    q = [
      s / 4,
      (m[0][1] + m[1][0]) / s,
      (m[0][2] + m[2][0]) / s,
      (m[2][1] - m[1][2]) / s,
    ]
  } else if (m[1][1] > m[2][2]) {
    const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2
    q = [
      (m[0][1] + m[1][0]) / s,
      s / 4,
      (m[1][2] + m[2][1]) / s,
      (m[0][2] - m[2][0]) / s,
    ]
  } else {
    const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2
    q = [
      (m[0][2] + m[2][0]) / s,
      (m[1][2] + m[2][1]) / s,
      s / 4,
      (m[1][0] - m[0][1]) / s,
    ]
  }
  const length = Math.hypot(...q)
  return q.map((value) => value / length) as Quat
}

/** Rotation of the camera in `rub`, whichever convention the pose came in. */
export function rubRotation(camera: SourceCamera): Mat3 {
  const m = quatToMatrix(camera.quaternion)
  if (camera.coordinateSystem !== "rdf") return m
  return m.map(([a, b, c]) => [a, -b, -c]) as Mat3
}

function rotate(m: Mat3, v: Vec3): Vec3 {
  return [dot(m[0], v), dot(m[1], v), dot(m[2], v)]
}

/** The level frame of the source camera: its heading flattened onto the floor plane, and the right-hand side of it. */
function levelFrame(camera: SourceCamera): { forward: Vec3; right: Vec3 } {
  const [x, , z] = rotate(rubRotation(camera), [0, 0, -1])
  const length = Math.hypot(x, z)
  const forward: Vec3 = length < 1e-6 ? [0, 0, -1] : [x / length, 0, z / length]
  return { forward, right: [-forward[2], 0, forward[0]] }
}

/** Scales intrinsics to a new pixel grid. */
export function scaleIntrinsics(
  intrinsics: Intrinsics,
  width: number,
  height: number
): Intrinsics {
  const sx = width / intrinsics.width
  const sy = height / intrinsics.height
  return {
    cx: intrinsics.cx * sx,
    cy: intrinsics.cy * sy,
    fx: intrinsics.fx * sx,
    fy: intrinsics.fy * sy,
    height,
    width,
  }
}

/** The source camera as the splat viewer needs it: `rub` pose and vertical field of view. */
export function toViewerCamera(camera: SourceCamera): WorldSourceCamera {
  const { height, fy } = camera.intrinsics
  return {
    position: camera.position,
    quaternion: matrixToQuat(rubRotation(camera)),
    verticalFovDegrees: (2 * Math.atan(height / (2 * fy)) * 180) / Math.PI,
  }
}

/**
 * Measures how far the source camera can walk along each of several bands
 * across its field of view before it meets a surface. Only the middle rows
 * count, so the floor and ceiling do not shorten the distance, and a low
 * percentile of the ranges stands in for the nearest surface so stray pixels
 * do not set it.
 */
export function measureBands(
  depth: DepthMap,
  camera: SourceCamera,
  bandCount = WORLD_RIG_BAND_COUNT
): RigBand[] {
  const rotation = rubRotation(camera)
  const { forward, right } = levelFrame(camera)
  const { cx, cy, fx, fy, height, width } = camera.intrinsics
  const scaleX = width / depth.width
  const scaleY = height / depth.height
  const firstRow = Math.floor(depth.height * WORLD_RIG_ROW_TRIM)
  const lastRow = Math.ceil(depth.height * (1 - WORLD_RIG_ROW_TRIM))

  return Array.from({ length: bandCount }, (_, band) => {
    const firstColumn = Math.floor((band * depth.width) / bandCount)
    const lastColumn = Math.floor(((band + 1) * depth.width) / bandCount)
    const ranges: number[] = []

    for (let row = firstRow; row < lastRow; row += 2) {
      for (let column = firstColumn; column < lastColumn; column += 2) {
        const z = depth.data[row * depth.width + column] ?? Number.NaN
        if (!Number.isFinite(z) || z <= 0) continue
        const u = (column + 0.5) * scaleX
        const v = (row + 0.5) * scaleY
        const point = rotate(rotation, [
          ((u - cx) / fx) * z,
          (-(v - cy) / fy) * z,
          -z,
        ])
        ranges.push(Math.hypot(dot(point, forward), dot(point, right)))
      }
    }

    ranges.sort((a, b) => a - b)
    const freeDistance =
      ranges.length >= 10
        ? (ranges[Math.floor(ranges.length * WORLD_RIG_RANGE_PERCENTILE)] ??
          WORLD_RIG_FALLBACK_FREE_DISTANCE)
        : WORLD_RIG_FALLBACK_FREE_DISTANCE

    const centreColumn = ((band + 0.5) / bandCount) * width
    return { azimuth: Math.atan((centreColumn - cx) / fx), freeDistance }
  })
}

/** What the still is mostly of: the distance to the subject in the middle of the frame, and whether it is a close-up. */
export interface SubjectMeasure {
  /** Horizontal distance below which nine tenths of the frame lies. */
  background: number
  /** Horizontal distance from the source camera to the subject. */
  distance: number
  isCloseUp: boolean
}

/**
 * Compares the median range of the middle of the frame with a high percentile
 * of the ranges across the whole frame. A subject that sits much closer than
 * the background means the still is a close-up, not a room.
 */
export function measureSubject(
  depth: DepthMap,
  camera: SourceCamera
): SubjectMeasure {
  const rotation = rubRotation(camera)
  const { forward, right } = levelFrame(camera)
  const { cx, cy, fx, fy, height, width } = camera.intrinsics
  const scaleX = width / depth.width
  const scaleY = height / depth.height
  const all: number[] = []
  const middle: number[] = []

  for (let row = 0; row < depth.height; row += 2) {
    for (let column = 0; column < depth.width; column += 2) {
      const z = depth.data[row * depth.width + column] ?? Number.NaN
      if (!Number.isFinite(z) || z <= 0) continue
      const point = rotate(rotation, [
        (((column + 0.5) * scaleX - cx) / fx) * z,
        (-((row + 0.5) * scaleY - cy) / fy) * z,
        -z,
      ])
      const range = Math.hypot(dot(point, forward), dot(point, right))
      all.push(range)
      const u = (column + 0.5) / depth.width
      const v = (row + 0.5) / depth.height
      if (u > 0.3 && u < 0.7 && v > 0.25 && v < 0.75) middle.push(range)
    }
  }

  if (all.length < 10 || middle.length < 10) {
    return {
      background: WORLD_RIG_FALLBACK_FREE_DISTANCE,
      distance: WORLD_RIG_FALLBACK_FREE_DISTANCE,
      isCloseUp: false,
    }
  }
  all.sort((a, b) => a - b)
  middle.sort((a, b) => a - b)
  const distance = middle[Math.floor(middle.length / 2)] as number
  const background = all[Math.floor(all.length * 0.9)] as number
  return {
    background,
    distance,
    isCloseUp: distance < background * WORLD_CLOSE_UP_RATIO,
  }
}

/** A level camera that has walked `angle` degrees round `pivot`, to the right of the source camera when positive, looking at it. */
function circleCamera(
  camera: SourceCamera,
  pivot: Vec3,
  angleDegrees: number,
  forward: Vec3,
  right: Vec3,
  radius: number
): RigCamera {
  const angle = (angleDegrees * Math.PI) / 180
  const position: Vec3 = [
    pivot[0] +
      (-forward[0] * Math.cos(angle) + right[0] * Math.sin(angle)) * radius,
    camera.position[1],
    pivot[2] +
      (-forward[2] * Math.cos(angle) + right[2] * Math.sin(angle)) * radius,
  ]
  return levelCameraFacing(position, pivot, forward)
}

function circlePivot(camera: SourceCamera, subject: SubjectMeasure) {
  const { forward, right } = levelFrame(camera)
  const pivot: Vec3 = [
    camera.position[0] + forward[0] * subject.distance,
    camera.position[1],
    camera.position[2] + forward[2] * subject.distance,
  ]
  return { forward, pivot, right }
}

/** Round one for a close-up: walk round the subject at the still's distance and height, always looking at it. */
export function buildCircleStepInRig(
  camera: SourceCamera,
  subject: SubjectMeasure
): RigCamera[] {
  const { forward, pivot, right } = circlePivot(camera, subject)
  return WORLD_CIRCLE_STEP_IN_ANGLES.map((angle) =>
    circleCamera(camera, pivot, angle, forward, right, subject.distance)
  )
}

/** Round two for a close-up: wider on the same circle, plus one view pulled straight back to show the room. */
export function buildCircleLookBackRig(
  camera: SourceCamera,
  subject: SubjectMeasure
): RigCamera[] {
  const { forward, pivot, right } = circlePivot(camera, subject)
  const wide = WORLD_CIRCLE_LOOK_BACK_ANGLES.map((angle) =>
    circleCamera(camera, pivot, angle, forward, right, subject.distance)
  )
  const pullBack = levelCameraFacing(
    [
      camera.position[0] -
        forward[0] * subject.distance * WORLD_CIRCLE_PULL_BACK_FRACTION,
      camera.position[1],
      camera.position[2] -
        forward[2] * subject.distance * WORLD_CIRCLE_PULL_BACK_FRACTION,
    ],
    pivot,
    forward
  )
  return [...wide, pullBack]
}

/** A level camera at `from` turned toward `to`; it keeps the height of `from`. */
export function levelCameraFacing(
  from: Vec3,
  to: Vec3,
  fallbackForward: Vec3
): RigCamera {
  const dx = to[0] - from[0]
  const dz = to[2] - from[2]
  const length = Math.hypot(dx, dz)
  const forward: Vec3 =
    length < 1e-6 ? fallbackForward : [dx / length, 0, dz / length]
  const right: Vec3 = [-forward[2], 0, forward[0]]
  const back: Vec3 = [-forward[0], 0, -forward[2]]
  const quaternion = matrixToQuat([
    [right[0], UP[0], back[0]],
    [right[1], UP[1], back[1]],
    [right[2], UP[2], back[2]],
  ])
  return { position: from, quaternion }
}

function standAlong(
  camera: SourceCamera,
  band: RigBand,
  fraction: number
): Vec3 {
  const { forward, right } = levelFrame(camera)
  const distance = band.freeDistance * fraction
  const ahead = distance * Math.cos(band.azimuth)
  const aside = distance * Math.sin(band.azimuth)
  return [
    camera.position[0] + forward[0] * ahead + right[0] * aside,
    camera.position[1],
    camera.position[2] + forward[2] * ahead + right[2] * aside,
  ]
}

function bandsByAzimuth(bands: RigBand[], order: "centre" | "edge"): RigBand[] {
  return [...bands].sort((a, b) =>
    order === "edge"
      ? Math.abs(b.azimuth) - Math.abs(a.azimuth)
      : Math.abs(a.azimuth) - Math.abs(b.azimuth)
  )
}

function centreBand(bands: RigBand[]): RigBand {
  return bandsByAzimuth(bands, "centre")[0] as RigBand
}

/**
 * Round one: step into the scene along the outer bands, at the source camera's
 * height, each looking across the scene's centre line.
 */
export function buildStepInRig(
  camera: SourceCamera,
  bands: RigBand[]
): RigCamera[] {
  const { forward, right } = levelFrame(camera)
  const aim = centreBand(bands).freeDistance * WORLD_AIM_DISTANCE_FRACTION
  return bandsByAzimuth(bands, "edge")
    .slice(0, WORLD_STEP_IN_VIEW_COUNT)
    .map((band) => {
      const position = standAlong(camera, band, WORLD_STEP_IN_DISTANCE_FRACTION)
      const offset: Vec3 = [
        position[0] - camera.position[0],
        0,
        position[2] - camera.position[2],
      ]
      // A camera that walked past the aim point would turn back toward the still. Aim at least
      // half its sideways offset beyond itself so it always looks across the room, not back.
      const ahead = Math.max(
        aim,
        dot(offset, forward) + Math.abs(dot(offset, right)) * 0.5
      )
      const target: Vec3 = [
        camera.position[0] + forward[0] * ahead,
        camera.position[1],
        camera.position[2] + forward[2] * ahead,
      ]
      return levelCameraFacing(position, target, forward)
    })
}

/**
 * Round two: stand deep along the middle bands and turn back toward where the
 * scene still was taken, so the new views show the side of the room the still
 * never saw.
 */
export function buildLookBackRig(
  camera: SourceCamera,
  bands: RigBand[]
): RigCamera[] {
  const { forward } = levelFrame(camera)
  return bandsByAzimuth(bands, "centre")
    .slice(0, WORLD_LOOK_BACK_VIEW_COUNT)
    .map((band) =>
      levelCameraFacing(
        standAlong(camera, band, WORLD_LOOK_BACK_DISTANCE_FRACTION),
        camera.position,
        forward
      )
    )
}

/** Atlas rejects target cameras that share one position (a pure-rotation rig). */
export function assertDistinctPositions(cameras: RigCamera[]): void {
  for (let i = 0; i < cameras.length; i += 1) {
    for (let j = i + 1; j < cameras.length; j += 1) {
      const a = cameras[i] as RigCamera
      const b = cameras[j] as RigCamera
      if (
        Math.hypot(
          a.position[0] - b.position[0],
          a.position[1] - b.position[1],
          a.position[2] - b.position[2]
        ) < 1e-3
      ) {
        throw new Error("The camera rig has two cameras at one position.")
      }
    }
  }
}
