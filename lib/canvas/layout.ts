import type { Rect } from "@xyflow/react"

import type { CanvasStepId } from "@/lib/atoms"
import {
  BURST_VIDEO_COUNT,
  DIRECTOR_VIDEO_COUNT,
  MAX_DIRECTOR_FRAMES,
  MAX_FRAME_SELECTS,
  MAX_PROP_SHEETS,
} from "@/lib/pipeline/constants"

/** Metadata and geometry for each of the 8 pipeline step groups on the canvas. */
export interface StepGroupLayoutSpec {
  /** Two-digit step badge (`"01"`–`"08"`). */
  code: string
  /** Default height in canvas pixels. */
  defaultHeight: number
  /** React Flow group node ID. */
  groupId: string
  /** Short model or capability label shown in the group header. */
  modelLabel: string
  /** Step identifier. */
  stepId: CanvasStepId
  /** Short title shown in the group header and top navigation bar. */
  title: string
  /** Fixed width in canvas pixels. */
  width: number
  /** Fixed X coordinate in canvas space. */
  x: number
  /** Base Y coordinate in canvas space. */
  y: number
}

/** Shared top edge for every step group so the row reads as one baseline. */
export const GROUP_BASELINE_Y = 24
export const GROUP_PADDING_X = 24
export const GROUP_HEADER_OFFSET_Y = 84
export const GROUP_PADDING_BOTTOM = 24

export const VARIANT_TILE_WIDTH = 216
export const VARIANT_TILE_HEIGHT = 344
export const VARIANT_GRID_GAP = 16
export const VARIANT_GRID_COLS = 5

export const SHEET_TILE_WIDTH = 400
export const SHEET_TILE_HEIGHT = 282
export const SHEET_STACK_GAP = 16

export const PROP_TILE_WIDTH = 400
export const PROP_TILE_HEIGHT = 304
export const PROP_STACK_GAP = 16
export const PROP_ADD_TILE_HEIGHT = 120
export const PROP_ADD_TILE_EMPTY_HEIGHT = 312

export const BURST_TILE_WIDTH = 352
export const BURST_TILE_HEIGHT = 268
export const BURST_GRID_GAP = 18
export const BURST_GRID_COLS = 3

export const FRAME_TILE_WIDTH = 208
export const FRAME_TILE_HEIGHT = 156
export const FRAME_TILE_GAP = 12
export const SELECT_ROW_LABEL_WIDTH = 128
export const SELECT_ROW_PADDING = 8
export const SELECT_ROW_HEIGHT = FRAME_TILE_HEIGHT + SELECT_ROW_PADDING * 2
export const SELECT_ROW_GAP = 12
export const SELECT_ROW_WIDTH =
  SELECT_ROW_LABEL_WIDTH +
  MAX_FRAME_SELECTS * (FRAME_TILE_WIDTH + FRAME_TILE_GAP) +
  SELECT_ROW_PADDING

export const DIRECTOR_INPUT_WIDTH = 400
export const DIRECTOR_INPUT_HEIGHT = 544
export const DIRECTOR_TILE_WIDTH = 424
export const DIRECTOR_TILE_HEIGHT = 536
export const DIRECTOR_TILE_GAP = 18

const SELECTS_GROUP_X = 4756
const STEP_GROUP_GAP = 120
const SELECTS_GROUP_WIDTH = GROUP_PADDING_X * 2 + SELECT_ROW_WIDTH
const DIRECTOR_GROUP_WIDTH =
  GROUP_PADDING_X * 2 +
  DIRECTOR_INPUT_WIDTH +
  DIRECTOR_VIDEO_COUNT * (DIRECTOR_TILE_WIDTH + DIRECTOR_TILE_GAP)
const DIRECTOR_GROUP_HEIGHT =
  GROUP_HEADER_OFFSET_Y + DIRECTOR_TILE_HEIGHT + GROUP_PADDING_BOTTOM
const SELECTS_GROUP_HEIGHT =
  GROUP_HEADER_OFFSET_Y +
  BURST_VIDEO_COUNT * SELECT_ROW_HEIGHT +
  (BURST_VIDEO_COUNT - 1) * SELECT_ROW_GAP +
  GROUP_PADDING_BOTTOM

/** Canonical ordered layout specifications for the 8 step groups. */
export const STEP_GROUP_SPECS: readonly StepGroupLayoutSpec[] = [
  {
    code: "01",
    defaultHeight: 664,
    groupId: "group-reference",
    modelLabel: "Portrait Input",
    stepId: "reference",
    title: "Reference",
    width: 360,
    x: 0,
    y: GROUP_BASELINE_Y,
  },
  {
    code: "02",
    defaultHeight: 812,
    groupId: "group-casting",
    modelLabel: "Nano Banana Pro · 2K",
    stepId: "casting",
    title: "Casting",
    width: 1192,
    x: 480,
    y: GROUP_BASELINE_Y,
  },
  {
    code: "03",
    defaultHeight: 420,
    groupId: "group-sheets",
    modelLabel: "GPT Image 2.5 Sunburst",
    stepId: "sheets",
    title: "Sheets",
    width: 448,
    x: 1792,
    y: GROUP_BASELINE_Y,
  },
  {
    code: "04",
    defaultHeight: 640,
    groupId: "group-scene",
    modelLabel: "16:9 Visual Still",
    stepId: "scene",
    title: "Scene",
    width: 448,
    x: 2360,
    y: GROUP_BASELINE_Y,
  },
  {
    code: "05",
    defaultHeight: 420,
    groupId: "group-props",
    modelLabel: `Optional · Up to ${MAX_PROP_SHEETS}`,
    stepId: "props",
    title: "Props",
    width: 448,
    x: 2928,
    y: GROUP_BASELINE_Y,
  },
  {
    code: "06",
    defaultHeight: 662,
    groupId: "group-bursts",
    modelLabel: "Seedance 2.5 · 6 × 5s",
    stepId: "bursts",
    title: "Bursts",
    width: 1140,
    x: 3496,
    y: GROUP_BASELINE_Y,
  },
  {
    code: "07",
    defaultHeight: SELECTS_GROUP_HEIGHT,
    groupId: "group-selects",
    modelLabel: `Up to ${MAX_FRAME_SELECTS} per burst`,
    stepId: "selects",
    title: "Selects",
    width: SELECTS_GROUP_WIDTH,
    x: SELECTS_GROUP_X,
    y: GROUP_BASELINE_Y,
  },
  {
    code: "08",
    defaultHeight: DIRECTOR_GROUP_HEIGHT,
    groupId: "group-director",
    modelLabel: `Seedance 2.5 · Draft 480p · Up to ${MAX_DIRECTOR_FRAMES} stills`,
    stepId: "director",
    title: "Director",
    width: DIRECTOR_GROUP_WIDTH,
    x: SELECTS_GROUP_X + SELECTS_GROUP_WIDTH + STEP_GROUP_GAP,
    y: GROUP_BASELINE_Y,
  },
] as const

const SPEC_BY_STEP_ID = new Map<CanvasStepId, StepGroupLayoutSpec>(
  STEP_GROUP_SPECS.map((spec) => [spec.stepId, spec])
)

/**
 * Computes the height of the `03 · Character Sheets` group for `selectedCount` cast members.
 */
export function computeSheetsGroupHeight(selectedCount: number): number {
  const baseSpec = SPEC_BY_STEP_ID.get("sheets")!
  if (selectedCount <= 1) {
    return baseSpec.defaultHeight
  }
  return Math.max(
    baseSpec.defaultHeight,
    GROUP_HEADER_OFFSET_Y +
      selectedCount * SHEET_TILE_HEIGHT +
      (selectedCount - 1) * SHEET_STACK_GAP +
      GROUP_PADDING_BOTTOM
  )
}

/**
 * Computes the height of the `05 · Props` group for `propCount` prop nodes
 * plus the trailing "Add props" tile (hidden once the cap is reached).
 */
export function computePropsGroupHeight(propCount: number): number {
  const baseSpec = SPEC_BY_STEP_ID.get("props")!
  const addTileHeight =
    propCount >= MAX_PROP_SHEETS
      ? 0
      : propCount === 0
        ? PROP_ADD_TILE_EMPTY_HEIGHT
        : PROP_ADD_TILE_HEIGHT + PROP_STACK_GAP
  return Math.max(
    baseSpec.defaultHeight,
    GROUP_HEADER_OFFSET_Y +
      propCount * (PROP_TILE_HEIGHT + PROP_STACK_GAP) +
      addTileHeight +
      GROUP_PADDING_BOTTOM
  )
}

/**
 * Computes the child position of a prop tile (`0..N-1`) relative to `group-props`.
 * Index `N` positions the trailing "Add props" tile.
 */
export function getPropTilePosition(propIndex: number): {
  x: number
  y: number
} {
  return {
    x: GROUP_PADDING_X,
    y: GROUP_HEADER_OFFSET_Y + propIndex * (PROP_TILE_HEIGHT + PROP_STACK_GAP),
  }
}

/**
 * Returns the bounding rectangle in canvas coordinates for a given step group,
 * used by `fitBounds` when focusing a step.
 */
export function getStepGroupRect(
  stepId: CanvasStepId,
  selectedCount = 0,
  propCount = 0
): Rect {
  const spec = SPEC_BY_STEP_ID.get(stepId) ?? STEP_GROUP_SPECS[0]!
  const height =
    stepId === "sheets"
      ? computeSheetsGroupHeight(selectedCount)
      : stepId === "props"
        ? computePropsGroupHeight(propCount)
        : spec.defaultHeight

  return {
    height,
    width: spec.width,
    x: spec.x,
    y: spec.y,
  }
}

/**
 * Computes the child position of a variant tile (`1..10`) relative to `group-casting`.
 */
export function getVariantTilePosition(variantNumber: number): {
  x: number
  y: number
} {
  const index = Math.max(0, variantNumber - 1)
  const col = index % VARIANT_GRID_COLS
  const row = Math.floor(index / VARIANT_GRID_COLS)
  return {
    x: GROUP_PADDING_X + col * (VARIANT_TILE_WIDTH + VARIANT_GRID_GAP),
    y: GROUP_HEADER_OFFSET_Y + row * (VARIANT_TILE_HEIGHT + VARIANT_GRID_GAP),
  }
}

/**
 * Computes the child position of a character sheet tile (`0..N-1`) relative to `group-sheets`.
 */
export function getSheetTilePosition(castIndex: number): {
  x: number
  y: number
} {
  return {
    x: GROUP_PADDING_X,
    y:
      GROUP_HEADER_OFFSET_Y + castIndex * (SHEET_TILE_HEIGHT + SHEET_STACK_GAP),
  }
}

/**
 * Computes the child position of a burst's selects row (`0..5`) relative to `group-selects`.
 */
export function getSelectRowPosition(burstIndex: number): {
  x: number
  y: number
} {
  return {
    x: GROUP_PADDING_X,
    y:
      GROUP_HEADER_OFFSET_Y + burstIndex * (SELECT_ROW_HEIGHT + SELECT_ROW_GAP),
  }
}

/**
 * Computes the child position of a selected frame tile relative to `group-selects`,
 * laid out left-to-right after the row's label column.
 */
export function getFrameTilePosition(
  burstIndex: number,
  frameIndex: number
): {
  x: number
  y: number
} {
  const row = getSelectRowPosition(burstIndex)
  return {
    x:
      row.x +
      SELECT_ROW_LABEL_WIDTH +
      frameIndex * (FRAME_TILE_WIDTH + FRAME_TILE_GAP),
    y: row.y + SELECT_ROW_PADDING,
  }
}

/**
 * Computes the child position of an Epic Director draft tile (`0..2`) relative to `group-director`.
 */
export function getDirectorTilePosition(videoIndex: number): {
  x: number
  y: number
} {
  return {
    x:
      GROUP_PADDING_X +
      DIRECTOR_INPUT_WIDTH +
      DIRECTOR_TILE_GAP +
      videoIndex * (DIRECTOR_TILE_WIDTH + DIRECTOR_TILE_GAP),
    y: GROUP_HEADER_OFFSET_Y,
  }
}

/**
 * Computes the child position of a burst monitor tile (`0..5`) relative to `group-bursts`.
 */
export function getBurstTilePosition(burstIndex: number): {
  x: number
  y: number
} {
  const col = burstIndex % BURST_GRID_COLS
  const row = Math.floor(burstIndex / BURST_GRID_COLS)
  return {
    x: GROUP_PADDING_X + col * (BURST_TILE_WIDTH + BURST_GRID_GAP),
    y: GROUP_HEADER_OFFSET_Y + row * (BURST_TILE_HEIGHT + BURST_GRID_GAP),
  }
}
