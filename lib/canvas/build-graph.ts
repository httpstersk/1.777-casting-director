import type { Edge, Node } from "@xyflow/react"

import type {
  CanvasStepId,
  DirectorTakeSlotRef,
  ExtraCharacterSlotRef,
  UploadedCharacterSheetSlotRef,
} from "@/lib/atoms"
import {
  BURST_DEFINITIONS,
  CAMERA_BURSTS_META_LABEL,
  DIRECTOR_VIDEO_COUNT,
  FACE_VARIANT_COUNT,
  MAX_PROP_SHEETS,
  isSceneDigestBurst,
  MAX_UPLOADED_SHEETS,
  SCENE_DIGEST_META_LABEL,
} from "@/lib/pipeline/constants"
import type { BurstId, DirectorVariationNumber } from "@/lib/pipeline/types"

import {
  BURST_FEATURE_TILE_HEIGHT,
  BURST_FEATURE_TILE_WIDTH,
  BURST_SECTION_LABEL_HEIGHT,
  BURST_TILE_HEIGHT,
  BURST_TILE_WIDTH,
  computeShotListContentHeight,
  computeStepGroupHeight,
  DIRECTOR_INPUT_HEIGHT,
  DIRECTOR_INPUT_WIDTH,
  DIRECTOR_TILE_HEIGHT,
  DIRECTOR_TILE_WIDTH,
  EXTRA_CHARACTER_HEIGHT,
  EXTRA_CHARACTER_WIDTH,
  getBurstSectionLabelPosition,
  getBurstTilePosition,
  getSceneDigestTilePosition,
  getDirectorTakeTilePosition,
  getDirectorTilePosition,
  getExtraCharacterPosition,
  getPropTilePosition,
  getSelectRowPosition,
  getSheetTilePosition,
  getVariantTilePosition,
  getVideoSheetTilePosition,
  GROUP_HEADER_OFFSET_Y,
  GROUP_PADDING_X,
  PREVIZ_NODE_HEIGHT,
  PREVIZ_NODE_WIDTH,
  PROP_TILE_HEIGHT,
  PROP_TILE_WIDTH,
  SCENE_INPUT_HEIGHT,
  SCENE_INPUT_WIDTH,
  SELECT_ROW_HEIGHT,
  SELECT_ROW_WIDTH,
  SELFIE_INPUT_HEIGHT,
  SELFIE_INPUT_WIDTH,
  SHEET_TILE_HEIGHT,
  SHEET_TILE_WIDTH,
  SHOT_LIST_WIDTH,
  STEP_GROUP_SPECS,
  VARIANT_TILE_HEIGHT,
  VARIANT_TILE_WIDTH,
  VIDEO_SHEET_TILE_HEIGHT,
  VIDEO_SHEET_TILE_WIDTH,
} from "./layout"

/** Data payload for a `stepGroup` container node. */
export interface StepGroupNodeData extends Record<string, unknown> {
  code: string
  stepId: CanvasStepId
  title: string
}

/** Data payload for a `variantTile` node (carries only the 1-based variant number). */
export interface VariantTileNodeData extends Record<string, unknown> {
  variantNumber: number
}

/** Data payload for a `sheetTile` node (carries only the 1-based variant number & cast index). */
export interface SheetTileNodeData extends Record<string, unknown> {
  castIndex: number
  variantNumber: number
}

/** Data payload for a `videoSheetTile` node inside `05 · Video Sheets`. */
export interface VideoSheetTileNodeData extends Record<string, unknown> {
  castIndex: number
  variantNumber: number
}

/** Data payload for an `extraCharacter` node (carries only the character ID). */
export interface ExtraCharacterNodeData extends Record<string, unknown> {
  characterId: string
}

/** Data payload for a `propTile` node (carries only the prop sheet ID). */
export interface PropTileNodeData extends Record<string, unknown> {
  propId: string
}

/** Data payload for a `burstTile` node (carries only the burst letter & canonical metadata). */
export interface BurstTileNodeData extends Record<string, unknown> {
  burstId: BurstId
  defaultGrammar: string
  defaultSubtitle: string
  defaultTitle: string
}

/** Data payload for a `sectionLabel` node inside `08 · Bursts`. */
export interface SectionLabelNodeData extends Record<string, unknown> {
  meta: string
  title: string
}

/** Data payload for a `selectRow` node (one per burst in `08 · Selects`). */
export interface SelectRowNodeData extends Record<string, unknown> {
  burstId: BurstId
  defaultGrammar: string
  defaultTitle: string
}

/**
 * Data payload for a `directorTile` node (one of two Epic Director drafts).
 * Tiles of a chat take also carry that take's id and number.
 */
export interface DirectorTileNodeData extends Record<string, unknown> {
  takeId?: string
  takeNumber?: number
  variationNumber: DirectorVariationNumber
}

/** Data payload for a `pipelineEdge` connecting steps on the canvas. */
export interface PipelineEdgeData extends Record<string, unknown> {
  fromStep: CanvasStepId
  toStep: CanvasStepId
}

/** Structural inputs that determine the set of nodes and edges on the canvas. */
export interface BuildCanvasGraphInput {
  /** Chat takes in render order, each with the draft slots it revises. */
  directorTakes: readonly DirectorTakeSlotRef[]
  /** Additional characters beside the main one, in cast-slot order. Their sheets follow the main cast's. */
  extraCharacters: readonly ExtraCharacterSlotRef[]
  /** True when the "Skip casting" switch is on — live UI state, not tied to a run. */
  isDirectCast: boolean
  /** Ordered IDs of the prop sheets in the `02 · Props` group. */
  propSheetIds: readonly string[]
  /** Ordered burst IDs shown as rows in `09 · Selects`. */
  selectBurstIds: readonly BurstId[]
  /** Ordered 1-based variant numbers currently selected by the user. */
  selectedVariantNumbers: readonly number[]
  /** Structural row count (`1` or `2`) of the Step 10 storyboard grid. */
  shotRowCount?: number
  /** User-uploaded character sheets added directly in `04 · Sheets`, in slot order. */
  uploadedCharacterSheets: readonly UploadedCharacterSheetSlotRef[]
}

type ChildNodeInput = Pick<Node, "id"> & {
  className?: string
  data?: Node["data"]
  height: number
  parentId: string
  position?: Node["position"]
  type: string
  width: number
}

/**
 * Shared style reference so non-draggable, non-selectable nodes keep pointer
 * events for their interactive controls without allocating a style object per node.
 */
const NODE_POINTER_STYLE = { pointerEvents: "all" } as const
const EMPTY_DATA: Record<string, unknown> = Object.freeze({})
const DEFAULT_CHILD_POSITION = Object.freeze({
  x: GROUP_PADDING_X,
  y: GROUP_HEADER_OFFSET_Y,
})
const BURST_DEFINITION_BY_ID = new Map(
  BURST_DEFINITIONS.map((def) => [def.burstId, def])
)

function childNode({
  className,
  data = EMPTY_DATA,
  height,
  position = DEFAULT_CHILD_POSITION,
  width,
  ...identity
}: ChildNodeInput): Node {
  return {
    ...identity,
    ...(className === undefined ? {} : { className }),
    data,
    draggable: false,
    extent: "parent",
    height,
    position,
    selectable: false,
    style: NODE_POINTER_STYLE,
    width,
    zIndex: 1,
  }
}

function pipelineEdge(
  id: string,
  source: string,
  target: string,
  fromStep: CanvasStepId,
  toStep: CanvasStepId
): Edge<PipelineEdgeData> {
  return {
    data: { fromStep, toStep },
    id,
    source,
    target,
    type: "pipelineEdge",
  }
}

const STATIC_GROUP_DATA = new Map<CanvasStepId, StepGroupNodeData>(
  STEP_GROUP_SPECS.map((spec) => [
    spec.stepId,
    Object.freeze({
      code: spec.code,
      stepId: spec.stepId,
      title: spec.title,
    }),
  ])
)

const STATIC_SELFIE_NODE: Node = childNode({
  height: SELFIE_INPUT_HEIGHT,
  id: "node-selfie-input",
  parentId: "group-reference",
  type: "selfieInput",
  width: SELFIE_INPUT_WIDTH,
})

const STATIC_VARIANT_NODES: readonly Node[] = Array.from(
  { length: FACE_VARIANT_COUNT },
  (_, index): Node => {
    const n = index + 1
    return childNode({
      data: { variantNumber: n } satisfies VariantTileNodeData,
      height: VARIANT_TILE_HEIGHT,
      id: `node-variant-${n}`,
      parentId: "group-casting",
      position: getVariantTilePosition(n),
      type: "variantTile",
      width: VARIANT_TILE_WIDTH,
    })
  }
)

const STATIC_VIDEO_SHEET_EMPTY_NODE: Node = childNode({
  height: VIDEO_SHEET_TILE_HEIGHT,
  id: "node-video-sheet-empty",
  parentId: "group-video-sheets",
  position: getVideoSheetTilePosition(0),
  type: "videoSheetEmpty",
  width: VIDEO_SHEET_TILE_WIDTH,
})

const STATIC_SCENE_NODE: Node = childNode({
  height: SCENE_INPUT_HEIGHT,
  id: "node-scene-input",
  parentId: "group-scene",
  type: "sceneInput",
  width: SCENE_INPUT_WIDTH,
})

const STATIC_PREVIZ_NODE: Node = childNode({
  height: PREVIZ_NODE_HEIGHT,
  id: "node-previz",
  parentId: "group-previz",
  type: "previzNode",
  width: PREVIZ_NODE_WIDTH,
})

const STATIC_BURST_NODES: readonly Node[] = [
  ...BURST_DEFINITIONS.map((def, index): Node => {
    const isDigest = isSceneDigestBurst(def.burstId)
    return childNode({
      data: {
        burstId: def.burstId,
        defaultGrammar: def.grammar,
        defaultSubtitle: def.subtitle,
        defaultTitle: def.title,
      } satisfies BurstTileNodeData,
      height: isDigest ? BURST_FEATURE_TILE_HEIGHT : BURST_TILE_HEIGHT,
      id: `node-burst-${def.burstId}`,
      parentId: "group-bursts",
      position: isDigest
        ? getSceneDigestTilePosition()
        : getBurstTilePosition(index),
      type: "burstTile",
      width: isDigest ? BURST_FEATURE_TILE_WIDTH : BURST_TILE_WIDTH,
    })
  }),
  childNode({
    data: {
      meta: CAMERA_BURSTS_META_LABEL,
      title: "Camera bursts",
    } satisfies SectionLabelNodeData,
    height: BURST_SECTION_LABEL_HEIGHT,
    id: "node-burst-label-camera",
    parentId: "group-bursts",
    position: getBurstSectionLabelPosition("camera"),
    type: "sectionLabel",
    width: BURST_FEATURE_TILE_WIDTH,
  }),
  childNode({
    data: {
      meta: SCENE_DIGEST_META_LABEL,
      title: "Scene Digest",
    } satisfies SectionLabelNodeData,
    height: BURST_SECTION_LABEL_HEIGHT,
    id: "node-burst-label-digest",
    parentId: "group-bursts",
    position: getBurstSectionLabelPosition("digest"),
    type: "sectionLabel",
    width: BURST_FEATURE_TILE_WIDTH,
  }),
]

const STATIC_DIRECTOR_INPUT_NODE: Node = childNode({
  height: DIRECTOR_INPUT_HEIGHT,
  id: "node-director-input",
  parentId: "group-director",
  type: "directorInput",
  width: DIRECTOR_INPUT_WIDTH,
})

const STATIC_DRAFT_NODES: readonly Node[] = Array.from(
  { length: DIRECTOR_VIDEO_COUNT },
  (_, index): Node => {
    const variationNumber = (index + 1) as DirectorVariationNumber
    return childNode({
      data: { variationNumber } satisfies DirectorTileNodeData,
      height: DIRECTOR_TILE_HEIGHT,
      id: `node-director-${variationNumber}`,
      parentId: "group-director",
      position: getDirectorTilePosition(index),
      type: "directorTile",
      width: DIRECTOR_TILE_WIDTH,
    })
  }
)

const STATIC_EDGE_REF_TO_PROPS = pipelineEdge(
  "edge-reference-to-props",
  "group-reference",
  "group-props",
  "reference",
  "props"
)
const STATIC_EDGE_PROPS_TO_CASTING = pipelineEdge(
  "edge-props-to-casting",
  "group-props",
  "group-casting",
  "props",
  "casting"
)
const STATIC_EDGE_CASTING_TO_SHEETS = pipelineEdge(
  "edge-casting-to-sheets",
  "group-casting",
  "group-sheets",
  "casting",
  "sheets"
)
const STATIC_EDGE_SHEETS_TO_VIDEO_SHEETS = pipelineEdge(
  "edge-sheets-to-video-sheets",
  "group-sheets",
  "group-video-sheets",
  "sheets",
  "videoSheets"
)
const STATIC_EDGE_VIDEO_SHEETS_TO_SCENE = pipelineEdge(
  "edge-video-sheets-to-scene",
  "group-video-sheets",
  "group-scene",
  "videoSheets",
  "scene"
)
const STATIC_EDGE_SCENE_TO_PREVIZ = pipelineEdge(
  "edge-scene-to-previz",
  "group-scene",
  "group-previz",
  "scene",
  "previz"
)
const STATIC_EDGE_PREVIZ_TO_BURSTS = pipelineEdge(
  "edge-previz-to-bursts",
  "group-previz",
  "group-bursts",
  "previz",
  "bursts"
)
const STATIC_EDGE_BURSTS_TO_SELECTS = pipelineEdge(
  "edge-bursts-to-selects",
  "group-bursts",
  "group-selects",
  "bursts",
  "selects"
)
const STATIC_EDGE_SELECTS_TO_SHOT_LIST = pipelineEdge(
  "edge-selects-to-shot-list",
  "group-selects",
  "group-shotlist",
  "selects",
  "shotList"
)
const STATIC_EDGE_SHOT_LIST_TO_DIRECTOR = pipelineEdge(
  "edge-shot-list-to-director",
  "group-shotlist",
  "group-director",
  "shotList",
  "director"
)

const DYNAMIC_CACHE_LIMIT = 512
const dynamicNodeCache = new Map<string, Node>()
const dynamicEdgeCache = new Map<string, Edge<PipelineEdgeData>>()

function cachedNode(key: string, create: () => Node): Node {
  const existing = dynamicNodeCache.get(key)
  if (existing) return existing
  if (dynamicNodeCache.size >= DYNAMIC_CACHE_LIMIT) {
    const oldest = dynamicNodeCache.keys().next()
    if (!oldest.done) dynamicNodeCache.delete(oldest.value)
  }
  const created = create()
  dynamicNodeCache.set(key, created)
  return created
}

function cachedEdge(
  key: string,
  create: () => Edge<PipelineEdgeData>
): Edge<PipelineEdgeData> {
  const existing = dynamicEdgeCache.get(key)
  if (existing) return existing
  if (dynamicEdgeCache.size >= DYNAMIC_CACHE_LIMIT) {
    const oldest = dynamicEdgeCache.keys().next()
    if (!oldest.done) dynamicEdgeCache.delete(oldest.value)
  }
  const created = create()
  dynamicEdgeCache.set(key, created)
  return created
}

/**
 * Pure function that builds the deterministic React Flow `{ nodes, edges }` graph.
 *
 * Performance invariant: depends ONLY on `selectedVariantNumbers`, `extraCharacters`,
 * `isDirectCast`, `propSheetIds`, and `directorTakes` (structural state).
 * Per-tile loading/ready/error updates flow directly through per-item Jotai atoms
 * inside each custom node component, avoiding graph-wide node rebuilds during streaming.
 */
export function buildCanvasGraph({
  directorTakes,
  extraCharacters,
  isDirectCast,
  propSheetIds,
  selectBurstIds,
  selectedVariantNumbers,
  shotRowCount = 1,
  uploadedCharacterSheets,
}: BuildCanvasGraphInput): {
  edges: Edge<PipelineEdgeData>[]
  nodes: Node[]
} {
  const castCount =
    selectedVariantNumbers.length +
    extraCharacters.length +
    uploadedCharacterSheets.length

  // 1. Group container nodes, structurally shared by (stepId, height)
  const groups = STEP_GROUP_SPECS.map((spec): Node => {
    const height = computeStepGroupHeight(spec.stepId, {
      extraCount: extraCharacters.length,
      propCount: propSheetIds.length,
      selectRowCount: selectBurstIds.length,
      selectedCount: castCount,
      shotRowCount,
      takeCount: directorTakes.length,
      uploadedSheetCount: uploadedCharacterSheets.length,
    })

    return cachedNode(`group:${spec.stepId}:${height}`, () => ({
      data: STATIC_GROUP_DATA.get(spec.stepId)!,
      draggable: false,
      height,
      id: spec.groupId,
      position: { x: spec.x, y: spec.y },
      selectable: false,
      style: NODE_POINTER_STYLE,
      type: "stepGroup",
      width: spec.width,
      zIndex: 0,
    }))
  })

  // 2b. Step 01 · Additional characters stacked under the selfie
  const extraNodes = extraCharacters.map(({ id }, index): Node =>
    cachedNode(`extra:${id}:${index}`, () =>
      childNode({
        data: { characterId: id } satisfies ExtraCharacterNodeData,
        height: EXTRA_CHARACTER_HEIGHT,
        id: `node-extra-${id}`,
        parentId: "group-reference",
        position: getExtraCharacterPosition(index),
        type: "extraCharacter",
        width: EXTRA_CHARACTER_WIDTH,
      })
    )
  )

  // 2c. Step 02 · Prop sheet nodes + trailing "Add props" tile inside group-props
  const propNodes = propSheetIds.map((propId, index): Node =>
    cachedNode(`prop:${propId}:${index}`, () =>
      childNode({
        data: { propId } satisfies PropTileNodeData,
        height: PROP_TILE_HEIGHT,
        id: `node-prop-${propId}`,
        parentId: "group-props",
        position: getPropTilePosition(index),
        type: "propTile",
        width: PROP_TILE_WIDTH,
      })
    )
  )

  const addProp: Node[] =
    propSheetIds.length < MAX_PROP_SHEETS
      ? [
          cachedNode(`add-prop:${propSheetIds.length}`, () =>
            childNode({
              className: "canvas-node-glide",
              height: PROP_TILE_HEIGHT,
              id: "node-prop-add",
              parentId: "group-props",
              position: getPropTilePosition(propSheetIds.length),
              type: "propAdd",
              width: PROP_TILE_WIDTH,
            })
          ),
        ]
      : []

  // 4. Step 04 · Character Sheet tile nodes inside group-sheets + trailing upload slot.
  // Order: main character's selected variants, additional characters, then user-uploaded sheets.
  const castVariantNumbers = [
    ...selectedVariantNumbers,
    ...extraCharacters.map(({ slot }) => slot),
    ...uploadedCharacterSheets.map(({ slot }) => slot),
  ]
  const sheetTiles: Node[] = castVariantNumbers.map(
    (variantNumber, castIndex) =>
      cachedNode(`sheet:${variantNumber}:${castIndex}`, () =>
        childNode({
          data: {
            castIndex,
            variantNumber,
          } satisfies SheetTileNodeData,
          height: SHEET_TILE_HEIGHT,
          id: `node-sheet-${variantNumber}`,
          parentId: "group-sheets",
          position: getSheetTilePosition(castIndex),
          type: "sheetTile",
          width: SHEET_TILE_WIDTH,
        })
      )
  )
  const addSheet: Node[] =
    uploadedCharacterSheets.length < MAX_UPLOADED_SHEETS
      ? [
          cachedNode(`add-sheet:${castVariantNumbers.length}`, () =>
            childNode({
              className: "canvas-node-glide",
              height: SHEET_TILE_HEIGHT,
              id: "node-sheet-upload",
              parentId: "group-sheets",
              position: getSheetTilePosition(castVariantNumbers.length),
              type: "sheetUpload",
              width: SHEET_TILE_WIDTH,
            })
          ),
        ]
      : []
  const sheets: Node[] = [...sheetTiles, ...addSheet]

  // 4b. Step 05 · Character Video Sheets (one card per cast slot, or one empty slot).
  const videoSheets: Node[] =
    castVariantNumbers.length > 0
      ? castVariantNumbers.map((variantNumber, castIndex) =>
          cachedNode(`video-sheet:${variantNumber}:${castIndex}`, () =>
            childNode({
              data: {
                castIndex,
                variantNumber,
              } satisfies VideoSheetTileNodeData,
              height: VIDEO_SHEET_TILE_HEIGHT,
              id: `node-video-sheet-${variantNumber}`,
              parentId: "group-video-sheets",
              position: getVideoSheetTilePosition(castIndex),
              type: "videoSheetTile",
              width: VIDEO_SHEET_TILE_WIDTH,
            })
          )
        )
      : [STATIC_VIDEO_SHEET_EMPTY_NODE]

  // 8. Step 09 · One selects row per active or generated burst. Its frames scroll inside the row node.
  const selectRows = selectBurstIds.flatMap((burstId, burstIndex): Node[] => {
    const def = BURST_DEFINITION_BY_ID.get(burstId)
    if (!def) return []
    return [
      cachedNode(`select-row:${def.burstId}:${burstIndex}`, () =>
        childNode({
          data: {
            burstId: def.burstId,
            defaultGrammar: def.grammar,
            defaultTitle: def.title,
          } satisfies SelectRowNodeData,
          height: SELECT_ROW_HEIGHT,
          id: `node-select-row-${def.burstId}`,
          parentId: "group-selects",
          position: getSelectRowPosition(burstIndex),
          type: "selectRow",
          width: SELECT_ROW_WIDTH,
        })
      ),
    ]
  })

  const takes = directorTakes.flatMap((take, takeRow) =>
    take.slots.map((variationNumber): Node =>
      cachedNode(
        `take:${take.id}:${take.takeNumber}:${takeRow}:${variationNumber}`,
        () =>
          childNode({
            data: {
              takeId: take.id,
              takeNumber: take.takeNumber,
              variationNumber,
            } satisfies DirectorTileNodeData,
            height: DIRECTOR_TILE_HEIGHT,
            id: `node-director-take-${take.id}-${variationNumber}`,
            parentId: "group-director",
            position: getDirectorTakeTilePosition(takeRow, variationNumber - 1),
            type: "directorTile",
            width: DIRECTOR_TILE_WIDTH,
          })
      )
    )
  )

  const castEdges: Edge<PipelineEdgeData>[] =
    isDirectCast || selectedVariantNumbers.length === 0
      ? [STATIC_EDGE_CASTING_TO_SHEETS]
      : selectedVariantNumbers.map((variantNumber) =>
          cachedEdge(`edge-variant:${variantNumber}`, () =>
            pipelineEdge(
              `edge-variant-${variantNumber}-to-sheet`,
              `node-variant-${variantNumber}`,
              `node-sheet-${variantNumber}`,
              "casting",
              "sheets"
            )
          )
        )

  // Additional characters skip casting, so each feeds its sheet directly.
  const extraEdges = extraCharacters.map(({ id, slot }) =>
    cachedEdge(`edge-extra:${id}:${slot}`, () =>
      pipelineEdge(
        `edge-extra-${id}-to-sheet`,
        `node-extra-${id}`,
        `node-sheet-${slot}`,
        "reference",
        "sheets"
      )
    )
  )

  const videoSheetEdges: Edge<PipelineEdgeData>[] =
    castVariantNumbers.length > 0
      ? castVariantNumbers.map((variantNumber) =>
          cachedEdge(`edge-video-sheet:${variantNumber}`, () =>
            pipelineEdge(
              `edge-sheet-${variantNumber}-to-video-sheet`,
              `node-sheet-${variantNumber}`,
              `node-video-sheet-${variantNumber}`,
              "sheets",
              "videoSheets"
            )
          )
        )
      : [STATIC_EDGE_SHEETS_TO_VIDEO_SHEETS]

  const edges: Edge<PipelineEdgeData>[] = [
    STATIC_EDGE_REF_TO_PROPS,
    STATIC_EDGE_PROPS_TO_CASTING,
    ...castEdges,
    ...extraEdges,
    ...videoSheetEdges,
    STATIC_EDGE_VIDEO_SHEETS_TO_SCENE,
    STATIC_EDGE_SCENE_TO_PREVIZ,
    STATIC_EDGE_PREVIZ_TO_BURSTS,
    STATIC_EDGE_BURSTS_TO_SELECTS,
    STATIC_EDGE_SELECTS_TO_SHOT_LIST,
    STATIC_EDGE_SHOT_LIST_TO_DIRECTOR,
  ]

  const shotListHeight = computeShotListContentHeight(shotRowCount)
  const shotListNode = cachedNode(`shot-list:${shotListHeight}`, () =>
    childNode({
      height: shotListHeight,
      id: "node-shot-list",
      parentId: "group-shotlist",
      type: "shotListEditor",
      width: SHOT_LIST_WIDTH,
    })
  )

  const nodes = [
    ...groups,
    STATIC_SELFIE_NODE,
    ...extraNodes,
    ...propNodes,
    ...addProp,
    ...STATIC_VARIANT_NODES,
    ...sheets,
    ...videoSheets,
    STATIC_SCENE_NODE,
    STATIC_PREVIZ_NODE,
    ...STATIC_BURST_NODES,
    ...selectRows,
    shotListNode,
    STATIC_DIRECTOR_INPUT_NODE,
    ...STATIC_DRAFT_NODES,
    ...takes,
  ]
  return { edges, nodes }
}
