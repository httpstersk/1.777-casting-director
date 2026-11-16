import type {
  PrevizAsset,
  PrevizCamera,
  PrevizExtra,
  PrevizSetPiece,
  PrevizState,
  PrevizTransform,
  PrevizVec3,
} from "@/lib/pipeline/types"

import { cameraToTransform, type PrevizScaleMode, vec3 } from "./transform"

export const PREVIZ_CAMERA_ID = "camera"
export const SET_COPY_PREFIX = "set-copy-"

export type PrevizObjectKind = "camera" | "character" | "extra" | "prop" | "set"

/** The agent's data behind an object, kept so a view can draw what it is. */
export type PrevizObjectSource =
  | { asset: PrevizAsset; type: "asset" }
  | { camera: PrevizCamera; type: "camera" }
  | { extra: PrevizExtra; type: "extra" }
  | { piece: PrevizSetPiece; type: "set" }

/** One thing in the previz world that can be selected and transformed. */
export interface PrevizObject {
  /** As laid out by the agent, before any user edit. */
  base: PrevizTransform
  id: string
  isAdded: boolean
  isEdited: boolean
  isHidden: boolean
  kind: PrevizObjectKind
  label: string
  /** `base` for a stand-up object at its feet, `center` for a camera. */
  pivot: "base" | "center"
  scaleMode: PrevizScaleMode
  /** Width, height, and depth in metres as laid out, before the edit's scale. */
  size: PrevizVec3
  source: PrevizObjectSource
  /** Where the object stands now: the user's edit when there is one, else `base`. */
  transform: PrevizTransform
}

const CAMERA_SIZE = vec3(0.32, 0.22, 0.4)

function personSize(height: number): PrevizVec3 {
  return vec3(height * 0.45, height, height * 0.3)
}

function placed(x: number, y: number, z: number, yaw: number): PrevizTransform {
  return {
    position: vec3(x, y, z),
    rotation: vec3(0, yaw, 0),
    scale: vec3(1, 1, 1),
  }
}

/**
 * Every object of the world as the viewer, inspector, and object list see
 * it: layout items with the user's edits applied, extra copies added, deleted
 * pieces left out, and the blocking camera last.
 */
export function listPrevizObjects(previz: PrevizState): PrevizObject[] {
  const { layout } = previz
  if (!layout) return []

  const hidden = new Set(previz.hiddenIds)
  const removed = new Set(previz.removedIds)
  function withEdits(
    object: Omit<PrevizObject, "isEdited" | "isHidden" | "transform">
  ): PrevizObject {
    const edit = previz.edits[object.id]
    return {
      ...object,
      isEdited: Boolean(edit),
      isHidden: hidden.has(object.id),
      transform: edit ?? object.base,
    }
  }

  const assets = previz.assets.flatMap((asset) => {
    const placement = layout.placements.find(
      (item) => item.assetId === asset.id
    )
    if (!placement) return []
    return [
      withEdits({
        base: placed(placement.x, 0, placement.z, placement.yaw),
        id: asset.id,
        isAdded: false,
        kind: asset.kind,
        label: asset.label,
        pivot: "base",
        scaleMode: "uniform",
        size:
          asset.kind === "character"
            ? personSize(placement.height)
            : vec3(placement.height, placement.height, placement.height),
        source: { asset, type: "asset" },
      }),
    ]
  })

  const extras = (layout.extras ?? []).map((extra) =>
    withEdits({
      base: placed(extra.x, 0, extra.z, extra.yaw),
      id: extra.id,
      isAdded: false,
      kind: "extra",
      label: extra.label,
      pivot: "base",
      scaleMode: "uniform",
      size: personSize(extra.height),
      source: { extra, type: "extra" },
    })
  )

  const pieces = [
    ...layout.setPieces.filter((piece) => !removed.has(piece.id)),
    ...previz.addedSetPieces,
  ].map((piece) =>
    withEdits({
      base: placed(piece.x, piece.elevation ?? 0, piece.z, piece.yaw),
      id: piece.id,
      isAdded: piece.id.startsWith(SET_COPY_PREFIX),
      kind: "set",
      label: piece.label,
      pivot: "base",
      scaleMode: "free",
      size: vec3(piece.width, piece.height, piece.depth),
      source: { piece, type: "set" },
    })
  )

  const camera = previz.blockingCamera ?? layout.camera
  const cameraObject: PrevizObject = {
    base: cameraToTransform(layout.camera),
    id: PREVIZ_CAMERA_ID,
    isAdded: false,
    isEdited: previz.blockingCamera !== null,
    isHidden: false,
    kind: "camera",
    label: "Camera",
    pivot: "center",
    scaleMode: "none",
    size: CAMERA_SIZE,
    source: { camera, type: "camera" },
    transform: cameraToTransform(camera),
  }

  return [...assets, ...extras, ...pieces, cameraObject]
}

/** Size in metres as drawn: the laid-out size times the transform's scale. */
export function scaledSize(object: PrevizObject): PrevizVec3 {
  const { scale } = object.transform
  return vec3(
    object.size.x * scale.x,
    object.size.y * scale.y,
    object.size.z * scale.z
  )
}

/** Radius of a sphere around the object, for framing it. */
export function boundingRadius(object: PrevizObject): number {
  const size = scaledSize(object)
  return Math.max(0.3, Math.hypot(size.x, size.y, size.z) / 2)
}

/** Id for a new set piece copy that no piece uses yet. */
export function nextSetCopyId(previz: PrevizState): string {
  const taken = new Set(previz.addedSetPieces.map((piece) => piece.id))
  // With N existing IDs, one of the first N + 1 candidates must be free.
  const candidates = Array.from(
    { length: taken.size + 1 },
    (_, index) => `${SET_COPY_PREFIX}${index + 1}`
  )
  return candidates.find((id) => !taken.has(id))!
}

/** True when any object differs from the agent's layout (the camera has its own reset). */
export function hasWorldChanges(previz: PrevizState | null): boolean {
  if (!previz) return false
  return (
    Object.keys(previz.edits).length > 0 ||
    previz.addedSetPieces.length > 0 ||
    previz.hiddenIds.length > 0 ||
    previz.removedIds.length > 0
  )
}
