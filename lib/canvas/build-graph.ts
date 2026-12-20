import type { Edge, Node } from "@xyflow/react"

import type {
  CanvasStepId,
  DirectorTakeSlotRef,
  ExtraCharacterSlotRef,
  UploadedCharacterSheetSlotRef,
} from "@/lib/atoms"
import {
  BURST_DEFINITIONS,
  DIRECTOR_VIDEO_COUNT,
  FACE_VARIANT_COUNT,
  MAX_EXTRA_CHARACTERS,
  MAX_PROP_SHEETS,
  MAX_UPLOADED_SHEETS,
} from "@/lib/pipeline/constants"
import type { BurstId, DirectorVariationNumber } from "@/lib/pipeline/types"

import {
  BURST_TILE_HEIGHT,
  BURST_TILE_WIDTH,
  computeStepGroupHeight,
  DIRECTOR_INPUT_HEIGHT,
  DIRECTOR_INPUT_WIDTH,
  DIRECTOR_TILE_HEIGHT,
  DIRECTOR_TILE_WIDTH,
  EXTRA_CHARACTER_ADD_HEIGHT,
  EXTRA_CHARACTER_HEIGHT,
  EXTRA_CHARACTER_WIDTH,
  getBurstTilePosition,
  getDirectorTakeTilePosition,
  getDirectorTilePosition,
  getExtraCharacterPosition,
  getPropTilePosition,
  getSelectRowPosition,
  getSheetTilePosition,
  getVariantTilePosition,
  getVideoSheetTilePosition,
  SHOW_EXTRA_CHARACTER_ADD_TILE,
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
  SHOT_LIST_HEIGHT,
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
  height: number
  stepId: CanvasStepId
  title: string
  width: number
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

function childNode({
  className,
  data = {},
  height,
  position = { x: GROUP_PADDING_X, y: GROUP_HEADER_OFFSET_Y },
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
  uploadedCharacterSheets,
}: BuildCanvasGraphInput): {
  edges: Edge<PipelineEdgeData>[]
  nodes: Node[]
} {
  const castCount =
    selectedVariantNumbers.length +
    extraCharacters.length +
    uploadedCharacterSheets.length

  // 1. Group container nodes, each as tall as its own content
  const groups = STEP_GROUP_SPECS.map((spec): Node => {
    const height = computeStepGroupHeight(spec.stepId, {
      extraCount: extraCharacters.length,
      propCount: propSheetIds.length,
      selectRowCount: selectBurstIds.length,
      selectedCount: castCount,
      takeCount: directorTakes.length,
      uploadedSheetCount: uploadedCharacterSheets.length,
    })

    return {
      className: "canvas-node-glide",
      data: {
        code: spec.code,
        height,
        stepId: spec.stepId,
        title: spec.title,
        width: spec.width,
      } satisfies StepGroupNodeData,
      draggable: false,
      height,
      id: spec.groupId,
      position: { x: spec.x, y: spec.y },
      selectable: false,
      style: NODE_POINTER_STYLE,
      type: "stepGroup",
      width: spec.width,
      zIndex: 0,
    }
  })

  // 2. Step 01 · Selfie input node inside group-reference
  const selfie: Node = childNode({
    id: "node-selfie-input",
    parentId: "group-reference",
    height: SELFIE_INPUT_HEIGHT,
    width: SELFIE_INPUT_WIDTH,
    type: "selfieInput",
  })

  // 2b. Step 01 · Additional characters stacked under the selfie, then the add tile
  const extraNodes = extraCharacters.map(({ id }, index): Node =>
    childNode({
      data: { characterId: id } satisfies ExtraCharacterNodeData,
      id: `node-extra-${id}`,
      parentId: "group-reference",
      position: getExtraCharacterPosition(index),
      height: EXTRA_CHARACTER_HEIGHT,
      width: EXTRA_CHARACTER_WIDTH,
      type: "extraCharacter",
    })
  )

  const addExtra: Node[] =
    SHOW_EXTRA_CHARACTER_ADD_TILE &&
    extraCharacters.length < MAX_EXTRA_CHARACTERS
      ? [
          childNode({
            className: "canvas-node-glide",
            id: "node-extra-add",
            parentId: "group-reference",
            position: getExtraCharacterPosition(extraCharacters.length),
            height: EXTRA_CHARACTER_ADD_HEIGHT,
            width: EXTRA_CHARACTER_WIDTH,
            type: "extraCharacterAdd",
          }),
        ]
      : []

  // 2c. Step 02 · Prop sheet nodes + trailing "Add props" tile inside group-props
  const propNodes = propSheetIds.map((propId, index): Node =>
    childNode({
      data: { propId } satisfies PropTileNodeData,
      id: `node-prop-${propId}`,
      parentId: "group-props",
      position: getPropTilePosition(index),
      height: PROP_TILE_HEIGHT,
      width: PROP_TILE_WIDTH,
      type: "propTile",
    })
  )

  const addProp: Node[] =
    propSheetIds.length < MAX_PROP_SHEETS
      ? [
          childNode({
            id: "node-prop-add",
            parentId: "group-props",
            position: getPropTilePosition(propSheetIds.length),
            height: PROP_TILE_HEIGHT,
            width: PROP_TILE_WIDTH,
            type: "propAdd",
          }),
        ]
      : []

  // 3. Step 03 · 10 Variant tile nodes (5×2) inside group-casting
  const variants = Array.from(
    { length: FACE_VARIANT_COUNT },
    (_, index): Node => {
      const n = index + 1
      return childNode({
        data: { variantNumber: n } satisfies VariantTileNodeData,
        id: `node-variant-${n}`,
        parentId: "group-casting",
        position: getVariantTilePosition(n),
        height: VARIANT_TILE_HEIGHT,
        width: VARIANT_TILE_WIDTH,
        type: "variantTile",
      })
    }
  )

  // 4. Step 04 · Character Sheet tile nodes inside group-sheets + trailing upload slot.
  // Order: main character's selected variants, additional characters, then user-uploaded sheets.
  const castVariantNumbers = [
    ...selectedVariantNumbers,
    ...extraCharacters.map(({ slot }) => slot),
    ...uploadedCharacterSheets.map(({ slot }) => slot),
  ]
  const sheetTiles: Node[] = castVariantNumbers.map(
    (variantNumber, castIndex) =>
      childNode({
        data: {
          castIndex,
          variantNumber,
        } satisfies SheetTileNodeData,
        id: `node-sheet-${variantNumber}`,
        parentId: "group-sheets",
        position: getSheetTilePosition(castIndex),
        height: SHEET_TILE_HEIGHT,
        width: SHEET_TILE_WIDTH,
        type: "sheetTile",
      })
  )
  const addSheet: Node[] =
    uploadedCharacterSheets.length < MAX_UPLOADED_SHEETS
      ? [
          childNode({
            id: "node-sheet-upload",
            parentId: "group-sheets",
            position: getSheetTilePosition(castVariantNumbers.length),
            height: SHEET_TILE_HEIGHT,
            width: SHEET_TILE_WIDTH,
            type: "sheetUpload",
          }),
        ]
      : []
  const sheets: Node[] = [...sheetTiles, ...addSheet]

  // 4b. Step 05 · Character Video Sheets (one card per cast slot, or one empty slot).
  const videoSheets: Node[] =
    castVariantNumbers.length > 0
      ? castVariantNumbers.map((variantNumber, castIndex) =>
          childNode({
            data: {
              castIndex,
              variantNumber,
            } satisfies VideoSheetTileNodeData,
            id: `node-video-sheet-${variantNumber}`,
            parentId: "group-video-sheets",
            position: getVideoSheetTilePosition(castIndex),
            height: VIDEO_SHEET_TILE_HEIGHT,
            width: VIDEO_SHEET_TILE_WIDTH,
            type: "videoSheetTile",
          })
        )
      : [
          childNode({
            id: "node-video-sheet-empty",
            parentId: "group-video-sheets",
            position: getVideoSheetTilePosition(0),
            height: VIDEO_SHEET_TILE_HEIGHT,
            width: VIDEO_SHEET_TILE_WIDTH,
            type: "videoSheetEmpty",
          }),
        ]

  // 5. Step 06 · Scene input node inside group-scene
  const scene: Node = childNode({
    id: "node-scene-input",
    parentId: "group-scene",
    height: SCENE_INPUT_HEIGHT,
    width: SCENE_INPUT_WIDTH,
    type: "sceneInput",
  })

  // 6. Step 07 · Previz world inside group-previz
  const previz: Node = childNode({
    id: "node-previz",
    parentId: "group-previz",
    height: PREVIZ_NODE_HEIGHT,
    width: PREVIZ_NODE_WIDTH,
    type: "previzNode",
  })

  // 7. Step 07 · 6 Burst video monitor tile nodes (3×2, alphabetical) inside group-bursts
  const bursts = BURST_DEFINITIONS.map((def, index): Node =>
    childNode({
      data: {
        burstId: def.burstId,
        defaultGrammar: def.grammar,
        defaultSubtitle: def.subtitle,
        defaultTitle: def.title,
      } satisfies BurstTileNodeData,
      id: `node-burst-${def.burstId}`,
      parentId: "group-bursts",
      position: getBurstTilePosition(index),
      height: BURST_TILE_HEIGHT,
      width: BURST_TILE_WIDTH,
      type: "burstTile",
    })
  )

  // 8. Step 08 · One selects row per active or generated burst. Its frames scroll inside the row node.
  const burstDefinitionById = new Map(
    BURST_DEFINITIONS.map((def) => [def.burstId, def])
  )
  const selectRows = selectBurstIds.flatMap((burstId, burstIndex): Node[] => {
    const def = burstDefinitionById.get(burstId)
    if (!def) return []
    return [
      childNode({
        data: {
          burstId: def.burstId,
          defaultGrammar: def.grammar,
          defaultTitle: def.title,
        } satisfies SelectRowNodeData,
        id: `node-select-row-${def.burstId}`,
        parentId: "group-selects",
        position: getSelectRowPosition(burstIndex),
        height: SELECT_ROW_HEIGHT,
        width: SELECT_ROW_WIDTH,
        type: "selectRow",
      }),
    ]
  })

  // 9a. Step 09 · Shot list editor inside group-shotlist
  const shotList: Node = childNode({
    id: "node-shot-list",
    parentId: "group-shotlist",
    height: SHOT_LIST_HEIGHT,
    width: SHOT_LIST_WIDTH,
    type: "shotListEditor",
  })

  // 9b. Step 10 · Epic Director input node, 2 draft tiles, and one row per chat take inside group-director
  const directorInput: Node = childNode({
    id: "node-director-input",
    parentId: "group-director",
    height: DIRECTOR_INPUT_HEIGHT,
    width: DIRECTOR_INPUT_WIDTH,
    type: "directorInput",
  })

  const drafts = Array.from(
    { length: DIRECTOR_VIDEO_COUNT },
    (_, index): Node => {
      const variationNumber = (index + 1) as DirectorVariationNumber
      return childNode({
        data: { variationNumber } satisfies DirectorTileNodeData,
        id: `node-director-${variationNumber}`,
        parentId: "group-director",
        position: getDirectorTilePosition(index),
        height: DIRECTOR_TILE_HEIGHT,
        width: DIRECTOR_TILE_WIDTH,
        type: "directorTile",
      })
    }
  )

  const takes = directorTakes.flatMap((take, takeRow) =>
    take.slots.map((variationNumber): Node =>
      childNode({
        data: {
          takeId: take.id,
          takeNumber: take.takeNumber,
          variationNumber,
        } satisfies DirectorTileNodeData,
        id: `node-director-take-${take.id}-${variationNumber}`,
        parentId: "group-director",
        position: getDirectorTakeTilePosition(takeRow, variationNumber - 1),
        height: DIRECTOR_TILE_HEIGHT,
        width: DIRECTOR_TILE_WIDTH,
        type: "directorTile",
      })
    )
  )

  const castEdges: Edge<PipelineEdgeData>[] =
    isDirectCast || selectedVariantNumbers.length === 0
      ? [
          {
            data: { fromStep: "casting", toStep: "sheets" },
            id: "edge-casting-to-sheets",
            source: "group-casting",
            target: "group-sheets",
            type: "pipelineEdge",
          },
        ]
      : selectedVariantNumbers.map((variantNumber) => ({
          data: { fromStep: "casting", toStep: "sheets" },
          id: `edge-variant-${variantNumber}-to-sheet`,
          source: `node-variant-${variantNumber}`,
          target: `node-sheet-${variantNumber}`,
          type: "pipelineEdge",
        }))

  // Additional characters skip casting, so each feeds its sheet directly.
  const extraEdges = extraCharacters.map(
    ({ id, slot }): Edge<PipelineEdgeData> => ({
      data: { fromStep: "reference", toStep: "sheets" },
      id: `edge-extra-${id}-to-sheet`,
      source: `node-extra-${id}`,
      target: `node-sheet-${slot}`,
      type: "pipelineEdge",
    })
  )

  const videoSheetEdges: Edge<PipelineEdgeData>[] =
    castVariantNumbers.length > 0
      ? castVariantNumbers.map((variantNumber) => ({
          data: { fromStep: "sheets", toStep: "videoSheets" },
          id: `edge-sheet-${variantNumber}-to-video-sheet`,
          source: `node-sheet-${variantNumber}`,
          target: `node-video-sheet-${variantNumber}`,
          type: "pipelineEdge",
        }))
      : [
          {
            data: { fromStep: "sheets", toStep: "videoSheets" },
            id: "edge-sheets-to-video-sheets",
            source: "group-sheets",
            target: "group-video-sheets",
            type: "pipelineEdge",
          },
        ]

  const edges: Edge<PipelineEdgeData>[] = [
    {
      data: { fromStep: "reference", toStep: "props" },
      id: "edge-reference-to-props",
      source: "group-reference",
      target: "group-props",
      type: "pipelineEdge",
    },
    {
      data: { fromStep: "props", toStep: "casting" },
      id: "edge-props-to-casting",
      source: "group-props",
      target: "group-casting",
      type: "pipelineEdge",
    },
    ...castEdges,
    ...extraEdges,
    ...videoSheetEdges,
    {
      data: { fromStep: "videoSheets", toStep: "scene" },
      id: "edge-video-sheets-to-scene",
      source: "group-video-sheets",
      target: "group-scene",
      type: "pipelineEdge",
    },
    {
      data: { fromStep: "scene", toStep: "previz" },
      id: "edge-scene-to-previz",
      source: "group-scene",
      target: "group-previz",
      type: "pipelineEdge",
    },
    {
      data: { fromStep: "previz", toStep: "bursts" },
      id: "edge-previz-to-bursts",
      source: "group-previz",
      target: "group-bursts",
      type: "pipelineEdge",
    },
    {
      data: { fromStep: "bursts", toStep: "selects" },
      id: "edge-bursts-to-selects",
      source: "group-bursts",
      target: "group-selects",
      type: "pipelineEdge",
    },
    {
      data: { fromStep: "selects", toStep: "shotList" },
      id: "edge-selects-to-shot-list",
      source: "group-selects",
      target: "group-shotlist",
      type: "pipelineEdge",
    },
    {
      data: { fromStep: "shotList", toStep: "director" },
      id: "edge-shot-list-to-director",
      source: "group-shotlist",
      target: "group-director",
      type: "pipelineEdge",
    },
  ]

  const nodes = [
    ...groups,
    selfie,
    ...extraNodes,
    ...addExtra,
    ...propNodes,
    ...addProp,
    ...variants,
    ...sheets,
    ...videoSheets,
    scene,
    previz,
    ...bursts,
    ...selectRows,
    shotList,
    directorInput,
    ...drafts,
    ...takes,
  ]
  return { edges, nodes }
}
