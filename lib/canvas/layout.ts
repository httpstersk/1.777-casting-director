import type { Rect } from "@xyflow/react"

import type { CanvasStepId } from "@/lib/atoms"
import {
  BURST_VIDEO_COUNT,
  DIRECTOR_VIDEO_COUNT,
  FACE_VARIANT_COUNT,
  MAX_DIRECTOR_FRAMES,
  MAX_FRAME_SELECTS,
  MAX_PROP_SHEETS,
} from "@/lib/pipeline/constants"

/** Metadata and geometry for each of the 8 pipeline step groups on the canvas. */
export interface StepGroupLayoutSpec {
  /** Two-digit step badge (`"01"`–`"08"`). */
  code: string
  /** Height in canvas pixels with no cast or props yet; Sheets and Props grow past it. */
  defaultHeight: number
  /** React Flow group node ID. */
  groupId: string
  /** Short model or capability label shown in the group header. */
  modelLabel: string
  /** Step identifier. */
  stepId: CanvasStepId
  /** Short title shown in the group header and top navigation bar. */
  title: string
  /** Width in canvas pixels, derived from the group's content plus side padding. */
  width: number
  /** X coordinate in canvas space, derived from the previous group's right edge. */
  x: number
  /** Base Y coordinate in canvas space. */
  y: number
}

/** Shared top edge for every step group so the row reads as one baseline. */
export const GROUP_BASELINE_Y = 24

/** The one gap between sibling tiles, used by every group. */
export const TILE_GAP = 10

/**
 * Space between a group's edge and its content. Equal on the sides, the
 * bottom, and below the header (whose height is {@link GROUP_HEADER_OFFSET_Y}),
 * and equal to {@link TILE_GAP}, so every gutter in a group is the same width.
 */
export const GROUP_PADDING_X = TILE_GAP
export const GROUP_PADDING_BOTTOM = TILE_GAP
/** Header height, which is also where content starts. Keep in step with the header's `h-9` class. */
export const GROUP_HEADER_OFFSET_Y = 36
const STEP_GROUP_GAP = 72

export const SELFIE_INPUT_WIDTH = 312
export const SELFIE_INPUT_HEIGHT = 568

export const VARIANT_TILE_WIDTH = 216
export const VARIANT_TILE_HEIGHT = 344
export const VARIANT_GRID_COLS = 5
const VARIANT_GRID_ROWS = Math.ceil(FACE_VARIANT_COUNT / VARIANT_GRID_COLS)

export const SHEET_TILE_WIDTH = 400
export const SHEET_TILE_HEIGHT = 282

export const SCENE_INPUT_WIDTH = 400
export const SCENE_INPUT_HEIGHT = 540

export const PROP_TILE_WIDTH = 400
export const PROP_TILE_HEIGHT = 304
export const PROP_ADD_TILE_HEIGHT = 120
/** The lone "Add props" tile stands in for a prop sheet, so it takes a full tile's height. */
export const PROP_ADD_TILE_EMPTY_HEIGHT = PROP_TILE_HEIGHT

export const BURST_TILE_WIDTH = 352
export const BURST_TILE_HEIGHT = 268
export const BURST_GRID_COLS = 3
const BURST_GRID_ROWS = Math.ceil(BURST_VIDEO_COUNT / BURST_GRID_COLS)

export const FRAME_TILE_WIDTH = 208
export const FRAME_TILE_HEIGHT = 156
export const SELECT_ROW_LABEL_WIDTH = 128
/** Inset of the frame tiles inside a row, the same 10px as every other gutter. */
export const SELECT_ROW_PADDING = TILE_GAP
export const SELECT_ROW_HEIGHT = FRAME_TILE_HEIGHT + SELECT_ROW_PADDING * 2
export const SELECT_ROW_WIDTH =
  SELECT_ROW_LABEL_WIDTH +
  span(MAX_FRAME_SELECTS, FRAME_TILE_WIDTH) +
  SELECT_ROW_PADDING

export const DIRECTOR_INPUT_WIDTH = 400
export const DIRECTOR_TILE_WIDTH = 424
/** Draft tiles and the input panel share one height so the group has no dead space under either. */
export const DIRECTOR_TILE_HEIGHT = 640
export const DIRECTOR_INPUT_HEIGHT = DIRECTOR_TILE_HEIGHT

/** Total length of `count` items of `size` separated by {@link TILE_GAP}. */
function span(count: number, size: number): number {
  return count <= 0 ? 0 : count * size + (count - 1) * TILE_GAP
}

/** Width of a group whose content is `contentWidth` wide, with side padding on both edges. */
function groupWidth(contentWidth: number): number {
  return GROUP_PADDING_X * 2 + contentWidth
}

/** Height of a group whose content is `contentHeight` tall, below the header and above the bottom padding. */
function groupHeight(contentHeight: number): number {
  return GROUP_HEADER_OFFSET_Y + contentHeight + GROUP_PADDING_BOTTOM
}

/**
 * Computes the height of the `03 · Character Sheets` group for `selectedCount` cast members.
 */
export function computeSheetsGroupHeight(selectedCount: number): number {
  return groupHeight(span(Math.max(1, selectedCount), SHEET_TILE_HEIGHT))
}

/**
 * Computes the height of the `05 · Props` group for `propCount` prop nodes
 * plus the trailing "Add props" tile (hidden once the cap is reached).
 */
export function computePropsGroupHeight(propCount: number): number {
  const hasAddTile = propCount < MAX_PROP_SHEETS
  const addTileHeight =
    propCount === 0 ? PROP_ADD_TILE_EMPTY_HEIGHT : PROP_ADD_TILE_HEIGHT
  const tilesHeight =
    propCount * PROP_TILE_HEIGHT + (hasAddTile ? addTileHeight : 0)
  const itemCount = propCount + (hasAddTile ? 1 : 0)

  return groupHeight(tilesHeight + (itemCount - 1) * TILE_GAP)
}

/**
 * Computes the height of one step group: its own content plus header and
 * padding. Groups are not equalised, so each ends where its content does.
 * Only Sheets (`selectedCount`) and Props (`propCount`) change size at runtime.
 */
export function computeStepGroupHeight(
  stepId: CanvasStepId,
  selectedCount = 0,
  propCount = 0
): number {
  switch (stepId) {
    case "reference":
      return groupHeight(SELFIE_INPUT_HEIGHT)
    case "casting":
      return groupHeight(span(VARIANT_GRID_ROWS, VARIANT_TILE_HEIGHT))
    case "sheets":
      return computeSheetsGroupHeight(selectedCount)
    case "scene":
      return groupHeight(SCENE_INPUT_HEIGHT)
    case "props":
      return computePropsGroupHeight(propCount)
    case "bursts":
      return groupHeight(span(BURST_GRID_ROWS, BURST_TILE_HEIGHT))
    case "selects":
      return groupHeight(span(BURST_VIDEO_COUNT, SELECT_ROW_HEIGHT))
    case "director":
      return groupHeight(Math.max(DIRECTOR_INPUT_HEIGHT, DIRECTOR_TILE_HEIGHT))
  }
}

const STEP_GROUP_SEEDS: readonly Omit<
  StepGroupLayoutSpec,
  "defaultHeight" | "x" | "y"
>[] = [
  {
    code: "01",
    groupId: "group-reference",
    modelLabel: "Portrait Input",
    stepId: "reference",
    title: "Reference",
    width: groupWidth(SELFIE_INPUT_WIDTH),
  },
  {
    code: "02",
    groupId: "group-casting",
    modelLabel: "Nano Banana Pro · 2K",
    stepId: "casting",
    title: "Casting",
    width: groupWidth(span(VARIANT_GRID_COLS, VARIANT_TILE_WIDTH)),
  },
  {
    code: "03",
    groupId: "group-sheets",
    modelLabel: "GPT Image 2.5 Sunburst",
    stepId: "sheets",
    title: "Sheets",
    width: groupWidth(SHEET_TILE_WIDTH),
  },
  {
    code: "04",
    groupId: "group-scene",
    modelLabel: "16:9 Visual Still",
    stepId: "scene",
    title: "Scene",
    width: groupWidth(SCENE_INPUT_WIDTH),
  },
  {
    code: "05",
    groupId: "group-props",
    modelLabel: `Optional · Up to ${MAX_PROP_SHEETS}`,
    stepId: "props",
    title: "Props",
    width: groupWidth(PROP_TILE_WIDTH),
  },
  {
    code: "06",
    groupId: "group-bursts",
    modelLabel: "Seedance 2.5 · 6 × 5s",
    stepId: "bursts",
    title: "Bursts",
    width: groupWidth(span(BURST_GRID_COLS, BURST_TILE_WIDTH)),
  },
  {
    code: "07",
    groupId: "group-selects",
    modelLabel: `Up to ${MAX_FRAME_SELECTS} per burst`,
    stepId: "selects",
    title: "Selects",
    width: groupWidth(SELECT_ROW_WIDTH),
  },
  {
    code: "08",
    groupId: "group-director",
    modelLabel: `Seedance 2.5 · Draft 480p · Up to ${MAX_DIRECTOR_FRAMES} stills`,
    stepId: "director",
    title: "Director",
    width: groupWidth(
      DIRECTOR_INPUT_WIDTH +
        DIRECTOR_VIDEO_COUNT * (DIRECTOR_TILE_WIDTH + TILE_GAP)
    ),
  },
]

/** Canonical ordered layout specifications for the 8 step groups, laid out left to right. */
export const STEP_GROUP_SPECS: readonly StepGroupLayoutSpec[] =
  STEP_GROUP_SEEDS.reduce<StepGroupLayoutSpec[]>((specs, seed) => {
    const previous = specs[specs.length - 1]
    specs.push({
      ...seed,
      defaultHeight: computeStepGroupHeight(seed.stepId),
      x: previous ? previous.x + previous.width + STEP_GROUP_GAP : 0,
      y: GROUP_BASELINE_Y,
    })
    return specs
  }, [])

const SPEC_BY_STEP_ID = new Map<CanvasStepId, StepGroupLayoutSpec>(
  STEP_GROUP_SPECS.map((spec) => [spec.stepId, spec])
)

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
    y: GROUP_HEADER_OFFSET_Y + propIndex * (PROP_TILE_HEIGHT + TILE_GAP),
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

  return {
    height: computeStepGroupHeight(stepId, selectedCount, propCount),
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
    x: GROUP_PADDING_X + col * (VARIANT_TILE_WIDTH + TILE_GAP),
    y: GROUP_HEADER_OFFSET_Y + row * (VARIANT_TILE_HEIGHT + TILE_GAP),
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
    y: GROUP_HEADER_OFFSET_Y + castIndex * (SHEET_TILE_HEIGHT + TILE_GAP),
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
    y: GROUP_HEADER_OFFSET_Y + burstIndex * (SELECT_ROW_HEIGHT + TILE_GAP),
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
      frameIndex * (FRAME_TILE_WIDTH + TILE_GAP),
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
      TILE_GAP +
      videoIndex * (DIRECTOR_TILE_WIDTH + TILE_GAP),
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
    x: GROUP_PADDING_X + col * (BURST_TILE_WIDTH + TILE_GAP),
    y: GROUP_HEADER_OFFSET_Y + row * (BURST_TILE_HEIGHT + TILE_GAP),
  }
}
