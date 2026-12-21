import type { EdgeTypes, NodeTypes } from "@xyflow/react"

import { PipelineEdge } from "@/components/canvas/edges/pipeline-edge"
import { BurstTileNode } from "@/components/canvas/nodes/burst-tile-node"
import { DirectorInputNode } from "@/components/canvas/nodes/director-input-node"
import { DirectorTileNode } from "@/components/canvas/nodes/director-tile-node"
import {
  ExtraCharacterAddNode,
  ExtraCharacterNode,
} from "@/components/canvas/nodes/extra-character-node"
import {
  PropAddNode,
  PropTileNode,
} from "@/components/canvas/nodes/prop-tile-node"
import { PrevizNode } from "@/components/canvas/nodes/previz-node"
import { SceneInputNode } from "@/components/canvas/nodes/scene-input-node"
import { SectionLabelNode } from "@/components/canvas/nodes/section-label-node"
import { SelectRowNode } from "@/components/canvas/nodes/select-row-node"
import { SelfieInputNode } from "@/components/canvas/nodes/selfie-input-node"
import {
  SheetTileNode,
  SheetUploadNode,
} from "@/components/canvas/nodes/sheet-tile-node"
import { ShotListNode } from "@/components/canvas/nodes/shot-list-node"
import { StepGroupNode } from "@/components/canvas/nodes/step-group-node"
import { VariantTileNode } from "@/components/canvas/nodes/variant-tile-node"
import {
  VideoSheetEmptyNode,
  VideoSheetTileNode,
} from "@/components/canvas/nodes/video-sheet-tile-node"

/**
 * Module-scoped nodeTypes registry passed to `<ReactFlow>`.
 * Kept at module scope so references remain strictly identical across renders.
 */
export const CANVAS_NODE_TYPES: NodeTypes = {
  burstTile: BurstTileNode,
  directorInput: DirectorInputNode,
  directorTile: DirectorTileNode,
  extraCharacter: ExtraCharacterNode,
  extraCharacterAdd: ExtraCharacterAddNode,
  previzNode: PrevizNode,
  propAdd: PropAddNode,
  propTile: PropTileNode,
  sceneInput: SceneInputNode,
  sectionLabel: SectionLabelNode,
  selectRow: SelectRowNode,
  selfieInput: SelfieInputNode,
  sheetTile: SheetTileNode,
  sheetUpload: SheetUploadNode,
  shotListEditor: ShotListNode,
  stepGroup: StepGroupNode,
  variantTile: VariantTileNode,
  videoSheetEmpty: VideoSheetEmptyNode,
  videoSheetTile: VideoSheetTileNode,
}

/**
 * Module-scoped edgeTypes registry passed to `<ReactFlow>`.
 */
export const CANVAS_EDGE_TYPES: EdgeTypes = {
  pipelineEdge: PipelineEdge,
}
