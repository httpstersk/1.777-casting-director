import {
  PREVIZ_MAX_EXTRAS,
  PREVIZ_MAX_SET_PIECES,
} from "@/lib/pipeline/constants"
import type { SubmitPrevizLayoutInput } from "@/lib/pipeline/schemas"
import type {
  PrevizAsset,
  PrevizCamera,
  PrevizEdit,
  PrevizExtra,
  PrevizLayout,
  PrevizPlacement,
  PrevizPose,
  PrevizSetPiece,
} from "@/lib/pipeline/types"

/** Height in metres given to a character the agent did not place. */
const DEFAULT_CHARACTER_HEIGHT = 1.75

/** Largest dimension in metres given to a prop the agent did not place. */
const DEFAULT_PROP_HEIGHT = 0.4

const DEFAULT_SET_PIECE_COLOR = "#6b6b73"

const MANNEQUIN_SPACING = 0.9
const MANNEQUIN_HEIGHT = 1.7
const MANNEQUIN_COLOR = "#8a8f99"

const MIN_FOV = 10
const MAX_FOV = 100

/** Asset id of a cast member, keyed by its cast slot so it survives reordering. */
export function characterAssetId(variantNumber: number): string {
  return `char-${variantNumber}`
}

/** Id of the n-th extra person (0-based). */
export function extraId(index: number): string {
  return `extra-${index + 1}`
}

/** Asset id of a prop sheet. */
export function propAssetId(propId: string): string {
  return `prop-${propId}`
}

/** Camera that frames a floor from the front, used when the agent's camera is unusable. */
export function defaultPrevizCamera(
  floorWidth: number,
  floorDepth: number
): PrevizCamera {
  return {
    fov: 40,
    position: {
      x: 0,
      y: 1.6,
      z: Math.max(floorWidth, floorDepth) * 0.9,
    },
    target: { x: 0, y: 1, z: 0 },
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min))
}

/**
 * Turns the agent's raw layout into one the renderer can trust: exactly one
 * placement per known asset (missing ones go in a default row, unknown and
 * duplicate ones are dropped), stable set-piece ids, a usable camera.
 */
export function sanitizePrevizLayout(
  input: SubmitPrevizLayoutInput,
  assetIds: readonly string[]
): PrevizLayout {
  const known = new Set(assetIds)
  const placed = new Map<string, PrevizPlacement>()
  for (const placement of input.placements) {
    if (known.has(placement.assetId) && !placed.has(placement.assetId)) {
      placed.set(placement.assetId, placement)
    }
  }

  const missing = assetIds.filter((id) => !placed.has(id))
  const rowSpacing = 1.2
  const rowStart = (-(missing.length - 1) * rowSpacing) / 2
  missing.forEach((assetId, index) => {
    placed.set(assetId, {
      assetId,
      height: assetId.startsWith("prop-")
        ? DEFAULT_PROP_HEIGHT
        : DEFAULT_CHARACTER_HEIGHT,
      x: rowStart + index * rowSpacing,
      yaw: 0,
      z: 0,
    })
  })

  const setPieces: PrevizSetPiece[] = input.setPieces
    .slice(0, PREVIZ_MAX_SET_PIECES)
    .map((piece, index) => ({
      ...piece,
      color: piece.color ?? DEFAULT_SET_PIECE_COLOR,
      id: `set-${index + 1}`,
    }))

  const extras: PrevizExtra[] = input.extras
    .slice(0, PREVIZ_MAX_EXTRAS)
    .map((extra, index) => ({ ...extra, id: extraId(index) }))
  const castCount = assetIds.filter((id) => id.startsWith("char-")).length
  const shortfall = Math.min(
    PREVIZ_MAX_EXTRAS - extras.length,
    input.peopleCount - castCount - extras.length
  )
  if (shortfall > 0) {
    const start = (-(shortfall - 1) * MANNEQUIN_SPACING) / 2
    for (let i = 0; i < shortfall; i += 1) {
      extras.push({
        color: MANNEQUIN_COLOR,
        height: MANNEQUIN_HEIGHT,
        id: extraId(extras.length),
        label: `Person ${extras.length + 1}`,
        pose: "standing",
        x: start + i * MANNEQUIN_SPACING,
        yaw: 0,
        z: input.floorDepth / 4,
      })
    }
  }

  const { camera } = input
  const isDegenerate =
    camera.position.x === camera.target.x &&
    camera.position.y === camera.target.y &&
    camera.position.z === camera.target.z

  return {
    camera: isDegenerate
      ? defaultPrevizCamera(input.floorWidth, input.floorDepth)
      : { ...camera, fov: clamp(camera.fov, MIN_FOV, MAX_FOV) },
    extras,
    floorDepth: input.floorDepth,
    floorWidth: input.floorWidth,
    placements: assetIds.map((id) => placed.get(id)!),
    setPieces,
  }
}

/**
 * Brings a layout saved by an earlier version up to the current shape: set
 * pieces drawn from a `shape` get a `kind`, and `extras` exists.
 */
export function normalizePrevizLayout(
  layout: PrevizLayout | null | undefined
): PrevizLayout | null {
  if (!layout) return null
  return {
    ...layout,
    extras: layout.extras ?? [],
    setPieces: layout.setPieces.map((piece) => {
      const legacy = piece as PrevizSetPiece & { shape?: string }
      const { shape, ...rest } = legacy
      return { ...rest, kind: rest.kind ?? (shape === "cylinder" ? "cylinder" : "box") }
    }),
  }
}

/** Where the agent put an asset or extra, or `null` when the id is unknown. */
export function findPlacement(
  layout: PrevizLayout,
  id: string
): { height: number; pose?: PrevizPose; x: number; yaw: number; z: number } | null {
  return (
    layout.placements.find((item) => item.assetId === id) ??
    layout.extras?.find((item) => item.id === id) ??
    null
  )
}

/** One character or prop that the cast and props currently call for. */
export interface PrevizSubject {
  id: string
  kind: PrevizAsset["kind"]
  label: string
  sourceImageUrl: string
}

/** Result of {@link planPrevizAssets}. */
export interface PrevizAssetPlan {
  /** Assets in subject order. Reused meshes stay ready; the rest are marked generating. */
  assets: PrevizAsset[]
  /** Ids of the assets that still need a mesh. */
  toBuild: string[]
}

/**
 * Reconciles built meshes with what the cast and props call for now. A mesh is
 * reused only while it is ready and was built from the same source image, so
 * replacing a sheet or prop image rebuilds just that one.
 */
export function planPrevizAssets(
  existing: readonly PrevizAsset[],
  subjects: readonly PrevizSubject[],
  startedAt: number,
  buildMeshes: boolean
): PrevizAssetPlan {
  const byId = new Map(existing.map((asset) => [asset.id, asset]))
  const toBuild: string[] = []

  const assets = subjects.map((subject): PrevizAsset => {
    const previous = byId.get(subject.id)
    if (
      previous &&
      previous.status === "ready" &&
      previous.modelUrl &&
      previous.sourceImageUrl === subject.sourceImageUrl
    ) {
      return { ...previous, kind: subject.kind, label: subject.label }
    }
    if (!buildMeshes) {
      return {
        id: subject.id,
        kind: subject.kind,
        label: subject.label,
        sourceImageUrl: subject.sourceImageUrl,
        status: "pending",
      }
    }
    toBuild.push(subject.id)
    return {
      id: subject.id,
      kind: subject.kind,
      label: subject.label,
      sourceImageUrl: subject.sourceImageUrl,
      startedAt,
      status: "generating",
    }
  })

  return { assets, toBuild }
}

const MIN_EDIT_SCALE = 0.25
const MAX_EDIT_SCALE = 4

/**
 * Applies a partial move to an item's edit, starting from where the layout
 * agent placed it when there is no edit yet. Scale stays within a sane range
 * and yaw wraps to `(-180, 180]`.
 */
export function applyEditPatch(
  placement: Pick<PrevizPlacement, "x" | "yaw" | "z">,
  edit: PrevizEdit | undefined,
  patch: Partial<PrevizEdit>
): PrevizEdit {
  const next = {
    scale: 1,
    x: placement.x,
    yaw: placement.yaw,
    z: placement.z,
    ...edit,
    ...patch,
  }
  const wrapped = ((((next.yaw + 180) % 360) + 360) % 360) - 180
  return {
    scale: clamp(next.scale, MIN_EDIT_SCALE, MAX_EDIT_SCALE),
    x: next.x,
    yaw: wrapped === -180 ? 180 : wrapped,
    z: next.z,
  }
}

/** Where an item stands now: the user's edit when there is one, else the agent's placement. */
export function resolvePlacement(
  placement: Pick<PrevizPlacement, "height" | "x" | "yaw" | "z">,
  edit: PrevizEdit | undefined
): { height: number; x: number; yaw: number; z: number } {
  if (!edit) return placement
  return {
    height: placement.height * edit.scale,
    x: edit.x,
    yaw: edit.yaw,
    z: edit.z,
  }
}
