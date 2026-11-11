import type { Object3D } from "three"

import type { PrevizTransform } from "@/lib/pipeline/types"

export const DEG_TO_RAD = Math.PI / 180
const RAD_TO_DEG = 180 / Math.PI

/** Metres, degrees, and scale steps a snapping move rounds to. */
export const SNAP_METRES = 0.25
export const SNAP_DEGREES = 15
export const SNAP_SCALE = 0.1

/** The transform of a live object, with rotation read in the same yaw-first order the viewer draws it. */
export function readTransform(object: Object3D): PrevizTransform {
  return {
    position: { x: object.position.x, y: object.position.y, z: object.position.z },
    rotation: {
      x: object.rotation.x * RAD_TO_DEG,
      y: object.rotation.y * RAD_TO_DEG,
      z: object.rotation.z * RAD_TO_DEG,
    },
    scale: { x: object.scale.x, y: object.scale.y, z: object.scale.z },
  }
}

export function applyTransform(object: Object3D, transform: PrevizTransform) {
  const { position, rotation, scale } = transform
  object.position.set(position.x, position.y, position.z)
  object.rotation.set(
    rotation.x * DEG_TO_RAD,
    rotation.y * DEG_TO_RAD,
    rotation.z * DEG_TO_RAD,
    "YXZ"
  )
  object.scale.set(scale.x, scale.y, scale.z)
}

export function snapTo(value: number, step: number): number {
  return Math.round(value / step) * step
}
