import type { Rect } from "@xyflow/react"

import type { CanvasStepId } from "@/lib/atoms"
import {
  CAMERA_BURST_DEFINITIONS,
  DEFAULT_ENABLED_BURST_IDS,
  DIRECTOR_VIDEO_COUNT,
  FACE_VARIANT_COUNT,
  MAX_PROP_SHEETS,
  MAX_UPLOADED_SHEETS,
  SHOT_LIST_GRID_COLS,
} from "@/lib/pipeline/constants"

/** Metadata and geometry for each of the 11 pipeline step groups on the canvas. */
export interface StepGroupLayoutSpec {
  /** Two-digit step badge, from "01" to "11". */
  code: string
  /** React Flow group node ID. */
  groupId: string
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
export interface StepGroupLayoutCounts {
  extraCount?: number
  propCount?: number
  selectRowCount?: number
  selectedCount?: number
  shotRowCount?: number
  takeCount?: number
  uploadedSheetCount?: number
}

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
  return (
    stepId === "casting" ||
    stepId === "sheets" ||
    stepId === "videoSheets" ||
    stepId === "bursts"
  )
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

export const VIDEO_SHEET_TILE_WIDTH = MODULE_WIDTH
export const VIDEO_SHEET_TILE_HEIGHT = TALL_MODULE_HEIGHT

/**
 * Extra vertical room for the Scene panel's Scene Digest toggle row (`44px`)
 * plus the collapsible Mood Board Style blend (`36px + gap`) and Director
 * notes (`36px + gap`) drawers so the brief textarea keeps its full height
 * even when both drawers are present.
 */
const SCENE_EXTRA_CONTROLS_HEIGHT = 44 + 2 * (36 + TILE_GAP)
export const SCENE_INPUT_WIDTH = MODULE_WIDTH
export const SCENE_INPUT_HEIGHT =
  TALL_MODULE_HEIGHT + SCENE_EXTRA_CONTROLS_HEIGHT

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

export const BURST_TILE_WIDTH = MODULE_WIDTH
export const BURST_TILE_HEIGHT = MODULE_HEIGHT
export const BURST_GRID_COLS = 3
const BURST_GRID_ROWS = Math.ceil(CAMERA_BURST_DEFINITIONS.length / BURST_GRID_COLS)
/** Quiet label row above each of the two burst sections. */
export const BURST_SECTION_LABEL_HEIGHT = 20
/** The Scene Digest monitor is two modules wide (16:9) beside a one-module side panel. */
export const BURST_FEATURE_MEDIA_WIDTH = 2 * MODULE_WIDTH + TILE_GAP
export const BURST_FEATURE_TILE_WIDTH = span(BURST_GRID_COLS, BURST_TILE_WIDTH)
export const BURST_FEATURE_TILE_HEIGHT = (BURST_FEATURE_MEDIA_WIDTH * 9) / 16
const BURST_CAMERA_GRID_TOP = BURST_SECTION_LABEL_HEIGHT + TILE_GAP
const BURST_DIGEST_LABEL_TOP =
  BURST_CAMERA_GRID_TOP + span(BURST_GRID_ROWS, BURST_TILE_HEIGHT) + TILE_GAP
const BURST_DIGEST_TILE_TOP =
  BURST_DIGEST_LABEL_TOP + BURST_SECTION_LABEL_HEIGHT + TILE_GAP
const BURSTS_CONTENT_HEIGHT = BURST_DIGEST_TILE_TOP + BURST_FEATURE_TILE_HEIGHT

export const FRAME_TILE_WIDTH = HALF_MODULE_WIDTH
export const SELECT_ROW_LABEL_WIDTH = HALF_MODULE_WIDTH
/** Inset of the frame tiles inside a row, the same 10px as every other gutter. */
export const SELECT_ROW_PADDING = TILE_GAP
/** Frames a selects row shows at once. Rows with more frames scroll horizontally. */
export const SELECT_ROW_VISIBLE_FRAMES = 6
/** Fixed 6-row baseline for Selects row height so adding burst methods never shrinks FrameTile thumbnails. */
const SELECT_ROW_GRID_DIVISOR = 6
export const SELECT_ROW_HEIGHT =
  (span(2, TALL_MODULE_HEIGHT) - (SELECT_ROW_GRID_DIVISOR - 1) * TILE_GAP) /
  SELECT_ROW_GRID_DIVISOR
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
 * The Storyboard is a 3-module-wide (`1220px`, matching Bursts and Director)
 * 4-column widescreen grid. At 1 row (0–4 shots) it aligns with the Director's
 * input panel; at 2 rows (5–8 shots) it expands so all 8 panels stay visible on
 * the canvas without nested scrolling.
 */
export const SHOT_LIST_WIDTH = 3 * MODULE_WIDTH + 2 * TILE_GAP
/** Height of one Storyboard panel row (slate header + 16:9 frame + Action/Camera/Dialogue). */
export const SHOT_CARD_ROW_HEIGHT = 336
/** Vertical chrome inside the Storyboard node above and below the grid (header, runtime bar, filmstrip, footer, gaps). */
const SHOT_LIST_CHROME_HEIGHT = 200
/** Minimum content height of the Storyboard node (1 row / empty), aligned with the Director input panel. */
export const SHOT_LIST_HEIGHT = DIRECTOR_INPUT_HEIGHT
export { SHOT_LIST_GRID_COLS }

/** Content height of the Storyboard editor node for `shotRowCount` (`1` or `2`) grid rows. */
export function computeShotListContentHeight(shotRowCount = 1): number {
  const rows = Math.max(1, shotRowCount)
  return Math.max(
    SHOT_LIST_HEIGHT,
    SHOT_LIST_CHROME_HEIGHT + span(rows, SHOT_CARD_ROW_HEIGHT)
  )
}

/** Group height of the `10 · Shot List` Storyboard step for `shotRowCount` grid rows. */
export function computeShotListGroupHeight(shotRowCount = 1): number {
  return groupHeight(computeShotListContentHeight(shotRowCount))
}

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
 * Computes the height of the `01 · Reference` group: the selfie plus one tile
 * per additional character.
 */
export function computeReferenceGroupHeight(extraCount: number): number {
  return groupHeight(
    SELFIE_INPUT_HEIGHT + extraCount * (TILE_GAP + EXTRA_CHARACTER_HEIGHT)
  )
}

/**
 * Computes the height of the `04 · Character Sheets` group for `selectedCount`
 * cast members plus the trailing "Upload character sheet" tile (hidden once
 * `uploadedCount` reaches {@link MAX_UPLOADED_SHEETS}).
 */
export function computeSheetsGroupHeight(
  selectedCount: number,
  uploadedCount = 0
): number {
  const hasUploadTile = uploadedCount < MAX_UPLOADED_SHEETS
  return groupHeight(
    span(
      Math.max(1, selectedCount + (hasUploadTile ? 1 : 0)),
      SHEET_TILE_HEIGHT
    )
  )
}

/**
 * Computes the height of the `05 · Video Sheets` group for `castCount`
 * character video-sheet cards (or 1 empty slot when no cast is picked yet).
 */
export function computeVideoSheetsGroupHeight(castCount: number): number {
  return groupHeight(span(Math.max(1, castCount), VIDEO_SHEET_TILE_HEIGHT))
}

/**
 * Computes the height of the `02 · Props` group for `propCount` prop nodes
 * plus the trailing "Add props" tile (hidden once the cap is reached).
 */
export function computePropsGroupHeight(propCount: number): number {
  const hasAddTile = propCount < MAX_PROP_SHEETS
  return groupHeight(span(propCount + (hasAddTile ? 1 : 0), PROP_TILE_HEIGHT))
}

/**
 * Computes the height of the `08 · Selects` group for `selectRowCount` active
 * or generated burst rows (at least 1).
 */
export function computeSelectsGroupHeight(selectRowCount: number): number {
  return groupHeight(span(Math.max(1, selectRowCount), SELECT_ROW_HEIGHT))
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
 * Reference (`extraCount`), Sheets (`selectedCount`, the whole cast), Props
 * (`propCount`), Selects (`selectRowCount`), and Director (`takeCount`, the
 * chat takes) change size at runtime.
 */
function computeStepContentGroupHeight(
  stepId: CanvasStepId,
  {
    extraCount = 0,
    propCount = 0,
    selectRowCount = DEFAULT_ENABLED_BURST_IDS.length,
    selectedCount = 0,
    shotRowCount = 1,
    takeCount = 0,
    uploadedSheetCount = 0,
  }: StepGroupLayoutCounts = {}
): number {
  switch (stepId) {
    case "reference":
      return computeReferenceGroupHeight(extraCount)
    case "casting":
      return groupHeight(span(VARIANT_GRID_ROWS, VARIANT_TILE_HEIGHT))
    case "sheets":
      return computeSheetsGroupHeight(selectedCount, uploadedSheetCount)
    case "videoSheets":
      return computeVideoSheetsGroupHeight(selectedCount)
    case "scene":
      return groupHeight(SCENE_INPUT_HEIGHT)
    case "props":
      return computePropsGroupHeight(propCount)
    case "previz":
      return groupHeight(PREVIZ_NODE_HEIGHT)
    case "bursts":
      return groupHeight(BURSTS_CONTENT_HEIGHT)
    case "selects":
      return computeSelectsGroupHeight(selectRowCount)
    case "shotList":
      return computeShotListGroupHeight(shotRowCount)
    case "director":
      return computeDirectorGroupHeight(takeCount)
  }
}

/** Height of one step group, including its bottom action bar when it has one. */
export function computeStepGroupHeight(
  stepId: CanvasStepId,
  counts: StepGroupLayoutCounts = {}
): number {
  return (
    computeStepContentGroupHeight(stepId, counts) +
    (hasStepFooter(stepId) ? STEP_FOOTER_HEIGHT : 0)
  )
}

type StepGroupSeed = Omit<StepGroupLayoutSpec, "defaultHeight" | "x" | "y">

const STEP_GROUP_SEEDS: readonly StepGroupSeed[] = [
  {
    code: "01",
    groupId: "group-reference",
    stepId: "reference",
    title: "Reference",
    width: groupWidth(SELFIE_INPUT_WIDTH),
  },
  {
    code: "02",
    groupId: "group-props",
    stepId: "props",
    title: "Props",
    width: groupWidth(PROP_TILE_WIDTH),
  },
  {
    code: "03",
    groupId: "group-casting",
    stepId: "casting",
    title: "Casting",
    width: groupWidth(span(VARIANT_GRID_COLS, VARIANT_TILE_WIDTH)),
  },
  {
    code: "04",
    groupId: "group-sheets",
    stepId: "sheets",
    title: "Sheets",
    width: groupWidth(SHEET_TILE_WIDTH),
  },
  {
    code: "05",
    groupId: "group-video-sheets",
    stepId: "videoSheets",
    title: "Video Sheets",
    width: groupWidth(VIDEO_SHEET_TILE_WIDTH),
  },
  {
    code: "06",
    groupId: "group-scene",
    stepId: "scene",
    title: "Scene",
    width: groupWidth(SCENE_INPUT_WIDTH),
  },
  {
    code: "07",
    groupId: "group-previz",
    stepId: "previz",
    title: "Previz",
    width: groupWidth(PREVIZ_NODE_WIDTH),
  },
  {
    code: "08",
    groupId: "group-bursts",
    stepId: "bursts",
    title: "Bursts",
    width: groupWidth(span(BURST_GRID_COLS, BURST_TILE_WIDTH)),
  },
  {
    code: "09",
    groupId: "group-selects",
    stepId: "selects",
    title: "Selects",
    width: groupWidth(SELECT_ROW_WIDTH),
  },
  {
    code: "10",
    groupId: "group-shotlist",
    stepId: "shotList",
    title: "Shot List",
    width: groupWidth(SHOT_LIST_WIDTH),
  },
  {
    code: "11",
    groupId: "group-director",
    stepId: "director",
    title: "Director",
    width: groupWidth(
      DIRECTOR_INPUT_WIDTH +
        DIRECTOR_VIDEO_COUNT * (DIRECTOR_TILE_WIDTH + TILE_GAP)
    ),
  },
]

/** Canonical layout for the step groups, ordered from left to right. */
export const STEP_GROUP_SPECS: readonly StepGroupLayoutSpec[] =
  STEP_GROUP_SEEDS.map((seed, index) => ({
    ...seed,
    x: STEP_GROUP_SEEDS.slice(0, index).reduce(
      (x, previous) => x + previous.width + STEP_GROUP_GAP,
      0
    ),
    y: GROUP_BASELINE_Y,
  }))

const SPEC_BY_STEP_ID = new Map<CanvasStepId, StepGroupLayoutSpec>(
  STEP_GROUP_SPECS.map((spec) => [spec.stepId, spec])
)

/** Formats a canonical step label such as `"08 · Bursts"` from {@link STEP_GROUP_SPECS}. */
export function formatStepLabel(stepId: CanvasStepId): string {
  const spec = SPEC_BY_STEP_ID.get(stepId)
  return spec ? `${spec.code} · ${spec.title}` : stepId
}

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
  counts: StepGroupLayoutCounts = {}
): Rect {
  const spec = SPEC_BY_STEP_ID.get(stepId) ?? STEP_GROUP_SPECS[0]!

  return {
    height: computeStepGroupHeight(stepId, counts),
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
 * Computes the child position of a character video-sheet tile (`0..N-1`) relative to `group-video-sheets`.
 */
export function getVideoSheetTilePosition(castIndex: number): {
  x: number
  y: number
} {
  return {
    x: GROUP_PADDING_X,
    y: GROUP_HEADER_OFFSET_Y + castIndex * (VIDEO_SHEET_TILE_HEIGHT + TILE_GAP),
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
    y:
      GROUP_HEADER_OFFSET_Y +
      BURST_CAMERA_GRID_TOP +
      row * (BURST_TILE_HEIGHT + TILE_GAP),
  }
}

/** Child position of the Scene Digest feature monitor relative to `group-bursts`. */
export function getSceneDigestTilePosition(): { x: number; y: number } {
  return { x: GROUP_PADDING_X, y: GROUP_HEADER_OFFSET_Y + BURST_DIGEST_TILE_TOP }
}

/** Child position of a burst section label relative to `group-bursts`. */
export function getBurstSectionLabelPosition(section: "camera" | "digest"): {
  x: number
  y: number
} {
  return {
    x: GROUP_PADDING_X,
    y:
      GROUP_HEADER_OFFSET_Y +
      (section === "camera" ? 0 : BURST_DIGEST_LABEL_TOP),
  }
}

/** Framing density for React Flow `fitBounds` / `fitView` transitions. */
export type CanvasFitMode = "overview" | "step"

/** Open-chrome and viewport measurements used to frame steps clear of HUD overlays. */
export interface CanvasFitPaddingInput {
  /** True when the desktop Threads sidebar is overlaying the left edge. */
  leftSidebarOpen?: boolean
  /** Framing mode: `"step"` for single-step focus, `"overview"` for full-pipeline fit. */
  mode: CanvasFitMode
  /** True when the desktop Director Chat sidebar is overlaying the right edge. */
  rightSidebarOpen?: boolean
  /** Current React Flow viewport height in pixels (0 when not yet measured). */
  viewportHeight?: number
  /** Current React Flow viewport width in pixels (0 when not yet measured). */
  viewportWidth?: number
}

const CHROME_TOP_INSET = 68
const CHROME_BOTTOM_INSET = 80
/** Matches `SIDEBAR_PANEL_EDGE` (`22rem - 0.5rem` = 344px) in `studio-shell.tsx`. */
const CHROME_SIDEBAR_INSET = 344
const MIN_USABLE_FIT_WIDTH = 240
const MIN_USABLE_FIT_HEIGHT = 200

const FIT_MARGIN_BY_MODE: Record<CanvasFitMode, { x: number; y: number }> = {
  overview: { x: 28, y: 20 },
  step: { x: 40, y: 24 },
}

function clampAxisPadding(
  start: number,
  end: number,
  viewportSpan: number | undefined,
  minUsableSpan: number
): [number, number] {
  if (!viewportSpan || viewportSpan <= 0) return [start, end]
  const total = start + end
  const maxTotal = Math.max(
    0,
    viewportSpan - Math.min(minUsableSpan, viewportSpan * 0.5)
  )
  if (total <= maxTotal || total === 0) return [start, end]
  const scale = maxTotal / total
  return [Math.floor(start * scale), Math.floor(end * scale)]
}

/** Asymmetric pixel padding compatible with React Flow v13 `fitBounds` and `fitView`. */
export interface CanvasFitPadding {
  bottom: number
  left: number
  right: number
  top: number
}

/**
 * Computes asymmetric pixel padding for React Flow v13 `fitBounds` / `fitView`
 * so focused steps and pipeline overviews stay clear of the floating header,
 * bottom dock, and open desktop sidebars.
 */
export function getCanvasFitPadding({
  leftSidebarOpen = false,
  mode,
  rightSidebarOpen = false,
  viewportHeight,
  viewportWidth,
}: CanvasFitPaddingInput): CanvasFitPadding {
  const margin = FIT_MARGIN_BY_MODE[mode]
  const rawLeft = margin.x + (leftSidebarOpen ? CHROME_SIDEBAR_INSET : 0)
  const rawRight = margin.x + (rightSidebarOpen ? CHROME_SIDEBAR_INSET : 0)
  const rawTop = CHROME_TOP_INSET + margin.y
  const rawBottom = CHROME_BOTTOM_INSET + margin.y

  const [left, right] = clampAxisPadding(
    rawLeft,
    rawRight,
    viewportWidth,
    MIN_USABLE_FIT_WIDTH
  )
  const [top, bottom] = clampAxisPadding(
    rawTop,
    rawBottom,
    viewportHeight,
    MIN_USABLE_FIT_HEIGHT
  )

  return { bottom, left, right, top }
}
