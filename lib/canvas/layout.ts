import type { Rect } from "@xyflow/react"

import type { CanvasStepId } from "@/lib/atoms"
import {
  BURST_VIDEO_COUNT,
  DIRECTOR_VIDEO_COUNT,
  FACE_VARIANT_COUNT,
  MAX_DIRECTOR_FRAMES,
  MAX_EXTRA_CHARACTERS,
  MAX_PROP_SHEETS,
} from "@/lib/pipeline/constants"

/** Metadata and geometry for each of the 10 pipeline step groups on the canvas. */
export interface StepGroupLayoutSpec {
  /** Step badge: two digits (`"01"`–`"10"`), or a letter after them for a step beside another (`"06B"`). */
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
/** Height of the full-width action button that closes Casting, Sheets and Bursts. */
export const STEP_FOOTER_ACTION_HEIGHT = 36
/** Reserved below a footer step's content: the gap above the button, then the button. */
export const STEP_FOOTER_HEIGHT = TILE_GAP + STEP_FOOTER_ACTION_HEIGHT
const STEP_GROUP_GAP = 72

/** Steps whose group closes with a bottom action bar instead of a header action. */
export function hasStepFooter(stepId: CanvasStepId): boolean {
  return stepId === "casting" || stepId === "sheets" || stepId === "bursts"
}

/*
 * Every tile and panel is cut from one module so the groups read as a single
 * grid. A module is 400 wide: a 225-tall media frame (16:9 at full width) over
 * a fixed caption bar. Narrow tiles take half a module's width, and tall
 * panels span two modules' height, both including the {@link TILE_GAP} they
 * swallow, so any mix of them lines up edge to edge.
 */
const MODULE_WIDTH = 400
const HALF_MODULE_WIDTH = (MODULE_WIDTH - TILE_GAP) / 2
/** Caption bar under every tile's media; `TileNode.Footer` fills it. */
const TILE_FOOTER_HEIGHT = 56
/** Media frame height shared by every one-module tile (16:9 at {@link MODULE_WIDTH}). */
const MODULE_MEDIA_HEIGHT = (MODULE_WIDTH * 9) / 16
const MODULE_HEIGHT = MODULE_MEDIA_HEIGHT + TILE_FOOTER_HEIGHT
const TALL_MODULE_HEIGHT = span(2, MODULE_HEIGHT)

export const SELFIE_INPUT_WIDTH = MODULE_WIDTH
export const SELFIE_INPUT_HEIGHT = TALL_MODULE_HEIGHT
/**
 * Portrait dropzone at the top of the Reference panel: one and a half modules
 * tall, so it ends level with the middle of Casting's second row and leaves
 * the panel's lower half-module for the skip toggle, notes, and submit button.
 */
export const SELFIE_DROPZONE_HEIGHT = MODULE_HEIGHT * 1.5 + TILE_GAP / 2

/**
 * Additional characters stack under the selfie at its width. Each, and the
 * trailing "Add character" tile, is half a module tall: two of them plus the
 * {@link TILE_GAP} between them make exactly one module.
 */
export const EXTRA_CHARACTER_WIDTH = SELFIE_INPUT_WIDTH
export const EXTRA_CHARACTER_HEIGHT = (MODULE_HEIGHT - TILE_GAP) / 2
export const EXTRA_CHARACTER_ADD_HEIGHT = EXTRA_CHARACTER_HEIGHT

/** Half-width portraits whose media matches {@link MODULE_MEDIA_HEIGHT}, so two rows equal one tall module. */
export const VARIANT_TILE_WIDTH = HALF_MODULE_WIDTH
export const VARIANT_TILE_HEIGHT = MODULE_HEIGHT
export const VARIANT_GRID_COLS = 5
const VARIANT_GRID_ROWS = Math.ceil(FACE_VARIANT_COUNT / VARIANT_GRID_COLS)

export const SHEET_TILE_WIDTH = MODULE_WIDTH
export const SHEET_TILE_HEIGHT = MODULE_HEIGHT

export const SCENE_INPUT_WIDTH = MODULE_WIDTH
export const SCENE_INPUT_HEIGHT = TALL_MODULE_HEIGHT

/** Prop sheets and the trailing "Add props" tile all fill one module. */
export const PROP_TILE_WIDTH = MODULE_WIDTH
export const PROP_TILE_HEIGHT = MODULE_HEIGHT

/**
 * The previz world is one panel two modules wide: a 16:9 viewport over a
 * toolbar of controls.
 */
export const PREVIZ_NODE_WIDTH = 2 * MODULE_WIDTH + TILE_GAP
export const PREVIZ_VIEWPORT_HEIGHT = (PREVIZ_NODE_WIDTH * 9) / 16
/** Viewport, three 10px gaps, two 28px control rows and the 36px build button, with the rest left as room for notes and errors. */
export const PREVIZ_NODE_HEIGHT = 618

/**
 * The world panel sits under Previz at its width: a 16:9 stage (the still and
 * views, then the splat viewer) over a toolbar.
 */
export const WORLD_NODE_WIDTH = PREVIZ_NODE_WIDTH
export const WORLD_VIEWPORT_HEIGHT = PREVIZ_VIEWPORT_HEIGHT
export const WORLD_TOOLBAR_HEIGHT = TILE_GAP + STEP_FOOTER_ACTION_HEIGHT
export const WORLD_NODE_HEIGHT = WORLD_VIEWPORT_HEIGHT + WORLD_TOOLBAR_HEIGHT

export const BURST_TILE_WIDTH = MODULE_WIDTH
export const BURST_TILE_HEIGHT = MODULE_HEIGHT
export const BURST_GRID_COLS = 3
const BURST_GRID_ROWS = Math.ceil(BURST_VIDEO_COUNT / BURST_GRID_COLS)

export const FRAME_TILE_WIDTH = HALF_MODULE_WIDTH
export const SELECT_ROW_LABEL_WIDTH = HALF_MODULE_WIDTH
/** Inset of the frame tiles inside a row, the same 10px as every other gutter. */
export const SELECT_ROW_PADDING = TILE_GAP
/** Frames a selects row shows at once. Rows with more frames scroll horizontally. */
export const SELECT_ROW_VISIBLE_FRAMES = 6
/** The three burst rows together span one tall module, so Selects ends on the shared grid line. */
export const SELECT_ROW_HEIGHT =
  (TALL_MODULE_HEIGHT - (BURST_VIDEO_COUNT - 1) * TILE_GAP) / BURST_VIDEO_COUNT
export const FRAME_TILE_HEIGHT = SELECT_ROW_HEIGHT - SELECT_ROW_PADDING * 2
export const SELECT_ROW_WIDTH =
  SELECT_ROW_LABEL_WIDTH +
  span(SELECT_ROW_VISIBLE_FRAMES, FRAME_TILE_WIDTH) +
  SELECT_ROW_PADDING

export const DIRECTOR_INPUT_WIDTH = MODULE_WIDTH
export const DIRECTOR_TILE_WIDTH = MODULE_WIDTH
/**
 * Each draft node is a tall module: a one-module 16:9 draft tile stacked over a
 * one-module stage-notes card.
 */
export const DIRECTOR_TILE_HEIGHT = TALL_MODULE_HEIGHT
/**
 * Height of the Camera field in the input panel: a 24px header and a 72px
 * look-line textarea, with the 8px gap between them.
 */
const DIRECTOR_CAMERA_FIELD_HEIGHT = 24 + 72 + 8
/**
 * The input panel is taller than the draft tiles by exactly the Camera field and
 * the node's own gap, so the Story field keeps the room it had without the field.
 */
export const DIRECTOR_INPUT_HEIGHT =
  DIRECTOR_TILE_HEIGHT + DIRECTOR_CAMERA_FIELD_HEIGHT + 10

/**
 * The shot list is one editor panel a module and a half wide, as tall as the
 * Director's input panel so the two groups end on the same grid line. Its rows
 * scroll inside it.
 */
export const SHOT_LIST_WIDTH = 2 * MODULE_WIDTH + TILE_GAP
export const SHOT_LIST_HEIGHT = DIRECTOR_INPUT_HEIGHT

/** Top of the Epic Director row `rowIndex` (`0` is the original run, `1..` are chat takes), inside its group. */
function getDirectorRowTop(rowIndex: number): number {
  return GROUP_HEADER_OFFSET_Y + rowIndex * (DIRECTOR_TILE_HEIGHT + TILE_GAP)
}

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
 * Computes the height of the `01 · Reference` group: the selfie, then one tile
 * per additional character, then the "Add character" tile while below the cap.
 */
export function computeReferenceGroupHeight(extraCount: number): number {
  const hasAddTile = extraCount < MAX_EXTRA_CHARACTERS
  const stackedCount = extraCount + (hasAddTile ? 1 : 0)

  return groupHeight(
    SELFIE_INPUT_HEIGHT + stackedCount * (TILE_GAP + EXTRA_CHARACTER_HEIGHT)
  )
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
  return groupHeight(span(propCount + (hasAddTile ? 1 : 0), PROP_TILE_HEIGHT))
}

/**
 * Computes the height of the `10 · Director` group: the original drafts and
 * the input panel, then one more row of draft tiles for each chat take.
 */
export function computeDirectorGroupHeight(takeCount: number): number {
  return groupHeight(
    Math.max(
      DIRECTOR_INPUT_HEIGHT,
      span(1 + Math.max(0, takeCount), DIRECTOR_TILE_HEIGHT)
    )
  )
}

/**
 * Computes the height of one step group: its own content plus header and
 * padding. Groups are not equalised, so each ends where its content does.
 * Only Reference (`extraCount`), Sheets (`selectedCount`, the whole cast),
 * Props (`propCount`) and Director (`takeCount`, the chat takes) change size
 * at runtime.
 */
function computeStepContentGroupHeight(
  stepId: CanvasStepId,
  selectedCount = 0,
  propCount = 0,
  extraCount = 0,
  takeCount = 0
): number {
  switch (stepId) {
    case "reference":
      return computeReferenceGroupHeight(extraCount)
    case "casting":
      return groupHeight(span(VARIANT_GRID_ROWS, VARIANT_TILE_HEIGHT))
    case "sheets":
      return computeSheetsGroupHeight(selectedCount)
    case "scene":
      return groupHeight(SCENE_INPUT_HEIGHT)
    case "props":
      return computePropsGroupHeight(propCount)
    case "previz":
      return groupHeight(PREVIZ_NODE_HEIGHT)
    case "world":
      return groupHeight(WORLD_NODE_HEIGHT)
    case "bursts":
      return groupHeight(span(BURST_GRID_ROWS, BURST_TILE_HEIGHT))
    case "selects":
      return groupHeight(span(BURST_VIDEO_COUNT, SELECT_ROW_HEIGHT))
    case "shotList":
      return groupHeight(SHOT_LIST_HEIGHT)
    case "director":
      return computeDirectorGroupHeight(takeCount)
  }
}

/** Height of one step group, including its bottom action bar when it has one. */
export function computeStepGroupHeight(
  stepId: CanvasStepId,
  selectedCount = 0,
  propCount = 0,
  extraCount = 0,
  takeCount = 0
): number {
  return (
    computeStepContentGroupHeight(
      stepId,
      selectedCount,
      propCount,
      extraCount,
      takeCount
    ) + (hasStepFooter(stepId) ? STEP_FOOTER_HEIGHT : 0)
  )
}

/** A step group seed. `below` stacks the group under another step's group instead of giving it a column. */
type StepGroupSeed = Omit<StepGroupLayoutSpec, "defaultHeight" | "x" | "y"> & {
  below?: CanvasStepId
}

const STEP_GROUP_SEEDS: readonly StepGroupSeed[] = [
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
    modelLabel: "Seedream 5.5 · 2K",
    stepId: "casting",
    title: "Casting",
    width: groupWidth(span(VARIANT_GRID_COLS, VARIANT_TILE_WIDTH)),
  },
  {
    code: "03",
    groupId: "group-sheets",
    modelLabel: "GPT Image 2.6 Sunburst",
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
    groupId: "group-previz",
    modelLabel: "Hunyuan3D · Orbit & drag",
    stepId: "previz",
    title: "Previz",
    width: groupWidth(PREVIZ_NODE_WIDTH),
  },
  {
    below: "previz",
    code: "06B",
    groupId: "group-world",
    modelLabel: "World Labs Atlas · Chisel",
    stepId: "world",
    title: "World",
    width: groupWidth(WORLD_NODE_WIDTH),
  },
  {
    code: "07",
    groupId: "group-bursts",
    modelLabel: `Seedance 2.5 · ${BURST_VIDEO_COUNT} × 5s`,
    stepId: "bursts",
    title: "Bursts",
    width: groupWidth(span(BURST_GRID_COLS, BURST_TILE_WIDTH)),
  },
  {
    code: "08",
    groupId: "group-selects",
    modelLabel: "Every distinct cut",
    stepId: "selects",
    title: "Selects",
    width: groupWidth(SELECT_ROW_WIDTH),
  },
  {
    code: "09",
    groupId: "group-shotlist",
    modelLabel: "Action · Dialogue · Camera",
    stepId: "shotList",
    title: "Shot List",
    width: groupWidth(SHOT_LIST_WIDTH),
  },
  {
    code: "10",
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

/**
 * Canonical ordered layout specifications for the step groups, laid out left to
 * right. A group seeded `below` another takes that group's column and does not
 * move the groups after it.
 */
export const STEP_GROUP_SPECS: readonly StepGroupLayoutSpec[] =
  STEP_GROUP_SEEDS.reduce<{
    lastColumn: StepGroupLayoutSpec | undefined
    specs: StepGroupLayoutSpec[]
  }>(
    (state, { below, ...seed }) => {
      const defaultHeight = computeStepGroupHeight(seed.stepId)
      const anchor = below
        ? state.specs.find((spec) => spec.stepId === below)
        : undefined

      if (anchor) {
        state.specs.push({
          ...seed,
          defaultHeight,
          x: anchor.x,
          y: anchor.y + anchor.defaultHeight + STEP_GROUP_GAP,
        })
        return state
      }

      const spec = {
        ...seed,
        defaultHeight,
        x: state.lastColumn
          ? state.lastColumn.x + state.lastColumn.width + STEP_GROUP_GAP
          : 0,
        y: GROUP_BASELINE_Y,
      }
      state.specs.push(spec)
      state.lastColumn = spec
      return state
    },
    { lastColumn: undefined, specs: [] }
  ).specs

const SPEC_BY_STEP_ID = new Map<CanvasStepId, StepGroupLayoutSpec>(
  STEP_GROUP_SPECS.map((spec) => [spec.stepId, spec])
)

/**
 * Computes the child position of an additional character (`0..N-1`) relative to
 * `group-reference`, stacked under the selfie. Index `N` positions the trailing
 * "Add character" tile.
 */
export function getExtraCharacterPosition(extraIndex: number): {
  x: number
  y: number
} {
  return {
    x: GROUP_PADDING_X,
    y:
      GROUP_HEADER_OFFSET_Y +
      SELFIE_INPUT_HEIGHT +
      TILE_GAP +
      extraIndex * (EXTRA_CHARACTER_HEIGHT + TILE_GAP),
  }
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
  propCount = 0,
  extraCount = 0,
  takeCount = 0
): Rect {
  const spec = SPEC_BY_STEP_ID.get(stepId) ?? STEP_GROUP_SPECS[0]!

  return {
    height: computeStepGroupHeight(
      stepId,
      selectedCount,
      propCount,
      extraCount,
      takeCount
    ),
    width: spec.width,
    x: spec.x,
    y: spec.y,
  }
}

/**
 * Returns the rectangle framing one chat take's row and the row above it, so
 * the new drafts show beside what they revise. `takeRow` is `0` for Take 2.
 */
export function getDirectorTakeRowRect(takeRow: number): Rect {
  const spec = SPEC_BY_STEP_ID.get("director") ?? STEP_GROUP_SPECS[0]!

  return {
    height: span(2, DIRECTOR_TILE_HEIGHT),
    width: spec.width,
    x: spec.x,
    y: spec.y + getDirectorRowTop(takeRow),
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
 * Computes the child position of a burst's selects row (`0..2`) relative to `group-selects`.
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
 * Computes the child position of a chat take's draft tile relative to
 * `group-director`. `takeRow` is `0` for Take 2; `videoIndex` is the draft's
 * column (`0..1`), aligned with the original drafts above.
 */
export function getDirectorTakeTilePosition(
  takeRow: number,
  videoIndex: number
): {
  x: number
  y: number
} {
  return {
    x: getDirectorTilePosition(videoIndex).x,
    y: getDirectorRowTop(takeRow + 1),
  }
}

/**
 * Computes the child position of a burst monitor tile (`0..2`) relative to `group-bursts`.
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
