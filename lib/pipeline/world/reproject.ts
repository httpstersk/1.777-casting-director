import { WORLD_FRAME_HEIGHT, WORLD_FRAME_WIDTH } from "../constants"
import {
  quatToMatrix,
  type Quat,
  type RigCamera,
  rubRotation,
  type SourceCamera,
  type Vec3,
} from "./camera-rig"
import type { DepthMap } from "./depth"

/** Nearest depth a reprojected surface may have; closer geometry is behind the lens. */
const NEAR = 0.05

/**
 * Longest world-space edge of a source pixel's triangle, in pixel footprints.
 * Longer edges cross a depth jump or a surface seen edge-on, so the triangle is
 * left out and Chisel invents that part instead of trusting a stretched skin.
 */
const MAX_EDGE_FOOTPRINTS = 5

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function rotateT(m: [Vec3, Vec3, Vec3], v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
    m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
    m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
  ]
}

/**
 * Renders the source camera's depth map as seen from `target`: the depth is
 * treated as a triangle mesh and z-buffered into the target's pixel grid.
 * Returns planar depth in the target's frame (0 where nothing was seen).
 */
export function reprojectDepth(
  depth: DepthMap,
  source: SourceCamera,
  target: RigCamera
): Float32Array {
  const width = WORLD_FRAME_WIDTH
  const height = WORLD_FRAME_HEIGHT
  const { cx, cy, fx, fy } = source.intrinsics
  const scaleX = source.intrinsics.width / depth.width
  const scaleY = source.intrinsics.height / depth.height
  const sourceRotation = rubRotation(source)
  const targetRotation = quatToMatrix(target.quaternion as Quat)

  // Target camera space (rub) of every source pixel; z holds planar depth, 0 for none.
  const count = depth.width * depth.height
  const px = new Float32Array(count)
  const py = new Float32Array(count)
  const pz = new Float32Array(count)
  const wx = new Float32Array(count)
  const wy = new Float32Array(count)
  const wz = new Float32Array(count)
  for (let row = 0; row < depth.height; row += 1) {
    for (let column = 0; column < depth.width; column += 1) {
      const i = row * depth.width + column
      const z = depth.data[i] as number
      if (!Number.isFinite(z) || z <= 0) continue
      const u = (column + 0.5) * scaleX
      const v = (row + 0.5) * scaleY
      const local: Vec3 = [((u - cx) / fx) * z, (-(v - cy) / fy) * z, -z]
      const world: Vec3 = [
        dot(sourceRotation[0], local) + source.position[0],
        dot(sourceRotation[1], local) + source.position[1],
        dot(sourceRotation[2], local) + source.position[2],
      ]
      wx[i] = world[0]
      wy[i] = world[1]
      wz[i] = world[2]
      const c = rotateT(targetRotation, [
        world[0] - target.position[0],
        world[1] - target.position[1],
        world[2] - target.position[2],
      ])
      const planar = -c[2]
      if (planar < NEAR) continue
      pz[i] = planar
      px[i] = cx + (fx * c[0]) / planar
      py[i] = cy - (fy * c[1]) / planar
    }
  }

  const out = new Float32Array(width * height)
  const inverse = new Float32Array(width * height)

  function edgeLength(a: number, b: number): number {
    return Math.hypot(
      (wx[a] as number) - (wx[b] as number),
      (wy[a] as number) - (wy[b] as number),
      (wz[a] as number) - (wz[b] as number)
    )
  }

  function drawTriangle(a: number, b: number, c: number) {
    const za = pz[a] as number
    const zb = pz[b] as number
    const zc = pz[c] as number
    if (za === 0 || zb === 0 || zc === 0) return

    const footprint = (depth.data[a] as number) / fx / (1 / scaleX)
    const limit = footprint * MAX_EDGE_FOOTPRINTS
    if (
      edgeLength(a, b) > limit ||
      edgeLength(b, c) > limit ||
      edgeLength(a, c) > limit
    ) {
      return
    }

    const ax = px[a] as number
    const ay = py[a] as number
    const bx = px[b] as number
    const by = py[b] as number
    const cxp = px[c] as number
    const cyp = py[c] as number
    const area = (bx - ax) * (cyp - ay) - (by - ay) * (cxp - ax)
    if (Math.abs(area) < 1e-9) return

    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cxp) - 0.5))
    const maxX = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cxp) - 0.5))
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cyp) - 0.5))
    const maxY = Math.min(height - 1, Math.ceil(Math.max(ay, by, cyp) - 0.5))
    if (maxX < minX || maxY < minY) return
    if ((maxX - minX) * (maxY - minY) > 40_000) return

    const ia = 1 / za
    const ib = 1 / zb
    const ic = 1 / zc
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const sx = x + 0.5
        const sy = y + 0.5
        const w0 = ((bx - sx) * (cyp - sy) - (by - sy) * (cxp - sx)) / area
        const w1 = ((cxp - sx) * (ay - sy) - (cyp - sy) * (ax - sx)) / area
        const w2 = 1 - w0 - w1
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue
        const inv = w0 * ia + w1 * ib + w2 * ic
        const index = y * width + x
        if (inv > (inverse[index] as number)) {
          inverse[index] = inv
          out[index] = 1 / inv
        }
      }
    }
  }

  for (let row = 0; row < depth.height - 1; row += 1) {
    for (let column = 0; column < depth.width - 1; column += 1) {
      const i = row * depth.width + column
      const right = i + 1
      const below = i + depth.width
      const diagonal = below + 1
      drawTriangle(i, right, below)
      drawTriangle(right, diagonal, below)
    }
  }
  return out
}
