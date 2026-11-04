import type { EdgeTypes, NodeTypes } from "@xyflow/react"

import { PipelineEdge } from "@/components/canvas/edges/pipeline-edge"
import { BurstTileNode } from "@/components/canvas/nodes/burst-tile-node"
import {
  PropAddNode,
  PropTileNode,
} from "@/components/canvas/nodes/prop-tile-node"
import { SceneInputNode } from "@/components/canvas/nodes/scene-input-node"
import { SelfieInputNode } from "@/components/canvas/nodes/selfie-input-node"
import {
  SheetsEmptyNode,
  SheetTileNode,
} from "@/components/canvas/nodes/sheet-tile-node"
import { StepGroupNode } from "@/components/canvas/nodes/step-group-node"
import { VariantTileNode } from "@/components/canvas/nodes/variant-tile-node"

/**
 * Module-scoped nodeTypes registry passed to `<ReactFlow>`.
 * Kept at module scope so references remain strictly identical across renders.
 */
export const CANVAS_NODE_TYPES: NodeTypes = {
  burstTile: BurstTileNode,
  propAdd: PropAddNode,
  propTile: PropTileNode,
  sceneInput: SceneInputNode,
  selfieInput: SelfieInputNode,
  sheetTile: SheetTileNode,
  sheetsEmpty: SheetsEmptyNode,
  stepGroup: StepGroupNode,
  variantTile: VariantTileNode,
}

/**
 * Module-scoped edgeTypes registry passed to `<ReactFlow>`.
 */
export const CANVAS_EDGE_TYPES: EdgeTypes = {
  pipelineEdge: PipelineEdge,
}
