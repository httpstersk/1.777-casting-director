import type { Edge, Node } from "@xyflow/react"

import type {
  CanvasStepId,
  DirectorTakeSlotRef,
  ExtraCharacterSlotRef,
} from "@/lib/atoms"
import {
  BURST_DEFINITIONS,
  DIRECTOR_VIDEO_COUNT,
  FACE_VARIANT_COUNT,
  MAX_EXTRA_CHARACTERS,
  MAX_PROP_SHEETS,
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
  WORLD_NODE_HEIGHT,
  WORLD_NODE_WIDTH,
} from "./layout"

/** Data payload for a `stepGroup` container node. */
export interface StepGroupNodeData extends Record<string, unknown> {
  code: string
  height: number
  modelLabel: string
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
  /** Ordered IDs of the prop sheets in the `05 · Props` group. */
  propSheetIds: readonly string[]
  /** Ordered 1-based variant numbers currently selected by the user. */
  selectedVariantNumbers: readonly number[]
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
  selectedVariantNumbers,
}: BuildCanvasGraphInput): {
  edges: Edge<PipelineEdgeData>[]
  nodes: Node[]
} {
  const nodes: Node[] = []
  const edges: Edge<PipelineEdgeData>[] = []
  const castCount = selectedVariantNumbers.length + extraCharacters.length

  // 1. Group container nodes, each as tall as its own content
  for (const spec of STEP_GROUP_SPECS) {
    const height = computeStepGroupHeight(
      spec.stepId,
      castCount,
      propSheetIds.length,
      extraCharacters.length,
      directorTakes.length
    )

    nodes.push({
      className: "canvas-node-glide",
      data: {
        code: spec.code,
        height,
        modelLabel: spec.modelLabel,
        stepId: spec.stepId,
        title: spec.title,
        width: spec.width,
      } satisfies StepGroupNodeData,
      draggable: false,
      id: spec.groupId,
      position: { x: spec.x, y: spec.y },
      selectable: false,
      style: {
        height,
        pointerEvents: "all",
        width: spec.width,
      },
      type: "stepGroup",
      zIndex: 0,
    })
  }

  // 2. Step 01 · Selfie input node inside group-reference
  nodes.push({
    data: {},
    draggable: false,
    extent: "parent",
    id: "node-selfie-input",
    parentId: "group-reference",
    position: { x: GROUP_PADDING_X, y: GROUP_HEADER_OFFSET_Y },
    selectable: false,
    style: {
      height: SELFIE_INPUT_HEIGHT,
      pointerEvents: "all",
      width: SELFIE_INPUT_WIDTH,
    },
    type: "selfieInput",
    zIndex: 1,
  })

  // 2b. Step 01 · Additional characters stacked under the selfie, then the add tile
  extraCharacters.forEach(({ id }, index) => {
    nodes.push({
      data: { characterId: id } satisfies ExtraCharacterNodeData,
      draggable: false,
      extent: "parent",
      id: `node-extra-${id}`,
      parentId: "group-reference",
      position: getExtraCharacterPosition(index),
      selectable: false,
      style: {
        height: EXTRA_CHARACTER_HEIGHT,
        pointerEvents: "all",
        width: EXTRA_CHARACTER_WIDTH,
      },
      type: "extraCharacter",
      zIndex: 1,
    })
  })

  if (extraCharacters.length < MAX_EXTRA_CHARACTERS) {
    nodes.push({
      className: "canvas-node-glide",
      data: {},
      draggable: false,
      extent: "parent",
      id: "node-extra-add",
      parentId: "group-reference",
      position: getExtraCharacterPosition(extraCharacters.length),
      selectable: false,
      style: {
        height: EXTRA_CHARACTER_ADD_HEIGHT,
        pointerEvents: "all",
        width: EXTRA_CHARACTER_WIDTH,
      },
      type: "extraCharacterAdd",
      zIndex: 1,
    })
  }

  // 3. Step 02 · 10 Variant tile nodes (5×2) inside group-casting
  for (let n = 1; n <= FACE_VARIANT_COUNT; n += 1) {
    nodes.push({
      data: { variantNumber: n } satisfies VariantTileNodeData,
      draggable: false,
      extent: "parent",
      id: `node-variant-${n}`,
      parentId: "group-casting",
      position: getVariantTilePosition(n),
      selectable: false,
      style: {
        height: VARIANT_TILE_HEIGHT,
        pointerEvents: "all",
        width: VARIANT_TILE_WIDTH,
      },
      type: "variantTile",
      zIndex: 1,
    })
  }

  // 4. Step 03 · Character Sheet tile nodes inside group-sheets (or empty placeholder).
  // The main character's selected variants come first, then each additional character.
  if (castCount === 0) {
    nodes.push({
      data: {},
      draggable: false,
      extent: "parent",
      id: "node-sheets-empty",
      parentId: "group-sheets",
      position: { x: GROUP_PADDING_X, y: GROUP_HEADER_OFFSET_Y },
      selectable: false,
      style: {
        height: SHEET_TILE_HEIGHT,
        pointerEvents: "all",
        width: SHEET_TILE_WIDTH,
      },
      type: "sheetsEmpty",
      zIndex: 1,
    })
  } else {
    const castVariantNumbers = [
      ...selectedVariantNumbers,
      ...extraCharacters.map(({ slot }) => slot),
    ]
    castVariantNumbers.forEach((variantNumber, castIndex) => {
      nodes.push({
        data: {
          castIndex,
          variantNumber,
        } satisfies SheetTileNodeData,
        draggable: false,
        extent: "parent",
        id: `node-sheet-${variantNumber}`,
        parentId: "group-sheets",
        position: getSheetTilePosition(castIndex),
        selectable: false,
        style: {
          height: SHEET_TILE_HEIGHT,
          pointerEvents: "all",
          width: SHEET_TILE_WIDTH,
        },
        type: "sheetTile",
        zIndex: 1,
      })
    })
  }

  // 5. Step 04 · Scene input node inside group-scene
  nodes.push({
    data: {},
    draggable: false,
    extent: "parent",
    id: "node-scene-input",
    parentId: "group-scene",
    position: { x: GROUP_PADDING_X, y: GROUP_HEADER_OFFSET_Y },
    selectable: false,
    style: {
      height: SCENE_INPUT_HEIGHT,
      pointerEvents: "all",
      width: SCENE_INPUT_WIDTH,
    },
    type: "sceneInput",
    zIndex: 1,
  })

  // 6. Step 05 · Prop sheet nodes + trailing "Add props" tile inside group-props
  propSheetIds.forEach((propId, index) => {
    nodes.push({
      data: { propId } satisfies PropTileNodeData,
      draggable: false,
      extent: "parent",
      id: `node-prop-${propId}`,
      parentId: "group-props",
      position: getPropTilePosition(index),
      selectable: false,
      style: {
        height: PROP_TILE_HEIGHT,
        pointerEvents: "all",
        width: PROP_TILE_WIDTH,
      },
      type: "propTile",
      zIndex: 1,
    })
  })

  if (propSheetIds.length < MAX_PROP_SHEETS) {
    nodes.push({
      data: {},
      draggable: false,
      extent: "parent",
      id: "node-prop-add",
      parentId: "group-props",
      position: getPropTilePosition(propSheetIds.length),
      selectable: false,
      style: {
        height: PROP_TILE_HEIGHT,
        pointerEvents: "all",
        width: PROP_TILE_WIDTH,
      },
      type: "propAdd",
      zIndex: 1,
    })
  }

  // 6b. Step 06 · Previz world inside group-previz
  nodes.push({
    data: {},
    draggable: false,
    extent: "parent",
    id: "node-previz",
    parentId: "group-previz",
    position: { x: GROUP_PADDING_X, y: GROUP_HEADER_OFFSET_Y },
    selectable: false,
    style: {
      height: PREVIZ_NODE_HEIGHT,
      pointerEvents: "all",
      width: PREVIZ_NODE_WIDTH,
    },
    type: "previzNode",
    zIndex: 1,
  })

  // 6c. Step 06B · World splat inside group-world, under Previz
  nodes.push({
    data: {},
    draggable: false,
    extent: "parent",
    id: "node-world",
    parentId: "group-world",
    position: { x: GROUP_PADDING_X, y: GROUP_HEADER_OFFSET_Y },
    selectable: false,
    style: {
      height: WORLD_NODE_HEIGHT,
      pointerEvents: "all",
      width: WORLD_NODE_WIDTH,
    },
    type: "worldNode",
    zIndex: 1,
  })

  // 7. Step 07 · 3 Burst video monitor tile nodes (3×1) inside group-bursts
  BURST_DEFINITIONS.forEach((def, index) => {
    nodes.push({
      data: {
        burstId: def.burstId,
        defaultGrammar: def.grammar,
        defaultSubtitle: def.subtitle,
        defaultTitle: def.title,
      } satisfies BurstTileNodeData,
      draggable: false,
      extent: "parent",
      id: `node-burst-${def.burstId}`,
      parentId: "group-bursts",
      position: getBurstTilePosition(index),
      selectable: false,
      style: {
        height: BURST_TILE_HEIGHT,
        pointerEvents: "all",
        width: BURST_TILE_WIDTH,
      },
      type: "burstTile",
      zIndex: 1,
    })
  })

  // 8. Step 08 · One selects row per burst. Its frames scroll inside the row node.
  BURST_DEFINITIONS.forEach((def, burstIndex) => {
    nodes.push({
      data: {
        burstId: def.burstId,
        defaultGrammar: def.grammar,
        defaultTitle: def.title,
      } satisfies SelectRowNodeData,
      draggable: false,
      extent: "parent",
      id: `node-select-row-${def.burstId}`,
      parentId: "group-selects",
      position: getSelectRowPosition(burstIndex),
      selectable: false,
      style: {
        height: SELECT_ROW_HEIGHT,
        pointerEvents: "all",
        width: SELECT_ROW_WIDTH,
      },
      type: "selectRow",
      zIndex: 1,
    })
  })

  // 9a. Step 09 · Shot list editor inside group-shotlist
  nodes.push({
    data: {},
    draggable: false,
    extent: "parent",
    id: "node-shot-list",
    parentId: "group-shotlist",
    position: { x: GROUP_PADDING_X, y: GROUP_HEADER_OFFSET_Y },
    selectable: false,
    style: {
      height: SHOT_LIST_HEIGHT,
      pointerEvents: "all",
      width: SHOT_LIST_WIDTH,
    },
    type: "shotListEditor",
    zIndex: 1,
  })

  // 9b. Step 10 · Epic Director input node, 2 draft tiles, and one row per chat take inside group-director
  nodes.push({
    data: {},
    draggable: false,
    extent: "parent",
    id: "node-director-input",
    parentId: "group-director",
    position: { x: GROUP_PADDING_X, y: GROUP_HEADER_OFFSET_Y },
    selectable: false,
    style: {
      height: DIRECTOR_INPUT_HEIGHT,
      pointerEvents: "all",
      width: DIRECTOR_INPUT_WIDTH,
    },
    type: "directorInput",
    zIndex: 1,
  })

  for (let index = 0; index < DIRECTOR_VIDEO_COUNT; index += 1) {
    const variationNumber = (index + 1) as DirectorVariationNumber
    nodes.push({
      data: { variationNumber } satisfies DirectorTileNodeData,
      draggable: false,
      extent: "parent",
      id: `node-director-${variationNumber}`,
      parentId: "group-director",
      position: getDirectorTilePosition(index),
      selectable: false,
      style: {
        height: DIRECTOR_TILE_HEIGHT,
        pointerEvents: "all",
        width: DIRECTOR_TILE_WIDTH,
      },
      type: "directorTile",
      zIndex: 1,
    })
  }

  directorTakes.forEach((take, takeRow) => {
    for (const variationNumber of take.slots) {
      nodes.push({
        data: {
          takeId: take.id,
          takeNumber: take.takeNumber,
          variationNumber,
        } satisfies DirectorTileNodeData,
        draggable: false,
        extent: "parent",
        id: `node-director-take-${take.id}-${variationNumber}`,
        parentId: "group-director",
        position: getDirectorTakeTilePosition(takeRow, variationNumber - 1),
        selectable: false,
        style: {
          height: DIRECTOR_TILE_HEIGHT,
          pointerEvents: "all",
          width: DIRECTOR_TILE_WIDTH,
        },
        type: "directorTile",
        zIndex: 1,
      })
    }
  })

  // 10. Pipeline edges between groups (and per selected variant -> sheet)
  edges.push({
    data: { fromStep: "reference", toStep: "casting" },
    id: "edge-reference-to-casting",
    source: "group-reference",
    target: "group-casting",
    type: "pipelineEdge",
  })

  if (isDirectCast || castCount === 0) {
    edges.push({
      data: { fromStep: "casting", toStep: "sheets" },
      id: "edge-casting-to-sheets",
      source: "group-casting",
      target: "group-sheets",
      type: "pipelineEdge",
    })
  } else {
    for (const variantNumber of selectedVariantNumbers) {
      edges.push({
        data: { fromStep: "casting", toStep: "sheets" },
        id: `edge-variant-${variantNumber}-to-sheet`,
        source: `node-variant-${variantNumber}`,
        target: `node-sheet-${variantNumber}`,
        type: "pipelineEdge",
      })
    }
  }

  // Additional characters skip casting, so each feeds its sheet directly.
  for (const { id, slot } of extraCharacters) {
    edges.push({
      data: { fromStep: "reference", toStep: "sheets" },
      id: `edge-extra-${id}-to-sheet`,
      source: `node-extra-${id}`,
      target: `node-sheet-${slot}`,
      type: "pipelineEdge",
    })
  }

  edges.push({
    data: { fromStep: "sheets", toStep: "scene" },
    id: "edge-sheets-to-scene",
    source: "group-sheets",
    target: "group-scene",
    type: "pipelineEdge",
  })

  edges.push({
    data: { fromStep: "scene", toStep: "props" },
    id: "edge-scene-to-props",
    source: "group-scene",
    target: "group-props",
    type: "pipelineEdge",
  })

  edges.push({
    data: { fromStep: "props", toStep: "previz" },
    id: "edge-props-to-previz",
    source: "group-props",
    target: "group-previz",
    type: "pipelineEdge",
  })

  edges.push({
    data: { fromStep: "previz", toStep: "bursts" },
    id: "edge-previz-to-bursts",
    source: "group-previz",
    target: "group-bursts",
    type: "pipelineEdge",
  })

  edges.push({
    data: { fromStep: "props", toStep: "world" },
    id: "edge-props-to-world",
    source: "group-props",
    target: "group-world",
    type: "pipelineEdge",
  })

  edges.push({
    data: { fromStep: "world", toStep: "bursts" },
    id: "edge-world-to-bursts",
    source: "group-world",
    target: "group-bursts",
    type: "pipelineEdge",
  })

  edges.push({
    data: { fromStep: "bursts", toStep: "selects" },
    id: "edge-bursts-to-selects",
    source: "group-bursts",
    target: "group-selects",
    type: "pipelineEdge",
  })

  edges.push({
    data: { fromStep: "selects", toStep: "shotList" },
    id: "edge-selects-to-shot-list",
    source: "group-selects",
    target: "group-shotlist",
    type: "pipelineEdge",
  })

  edges.push({
    data: { fromStep: "shotList", toStep: "director" },
    id: "edge-shot-list-to-director",
    source: "group-shotlist",
    target: "group-director",
    type: "pipelineEdge",
  })

  return { edges, nodes }
}
