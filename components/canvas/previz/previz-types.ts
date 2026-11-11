import type {
  PrevizAsset,
  PrevizCamera,
  PrevizEdit,
  PrevizLayout,
} from "@/lib/pipeline/types"

/** Imperative controls the node uses on the viewport's camera and renderer. */
export interface PrevizViewportHandle {
  /** The orbit camera as it is now. */
  getView: () => PrevizCamera
  /** True while a model or texture is still loading. */
  isLoading: () => boolean
  setView: (camera: PrevizCamera) => void
  /** Renders `camera` to a JPEG data URI at the blocking-frame size, with editing aids hidden. */
  snapshot: (camera: PrevizCamera) => string | null
}

/** Props for the 3D viewport. */
export interface PrevizViewportProps {
  assets: readonly PrevizAsset[]
  edits: Record<string, PrevizEdit>
  /** True draws built GLB meshes; false draws basic shapes. */
  highFidelity: boolean
  /** Called after a drag ends with where the item now stands. */
  onMoveItem: (assetId: string, x: number, z: number) => void
  onSelect: (assetId: string | null) => void
  /** True while an item is being dragged. */
  onDragChange: (isDragging: boolean) => void
  layout: PrevizLayout
  selectedId: string | null
  /** Scroll zooms the orbit camera only while this is true. */
  zoomEnabled: boolean
  handleRef: React.Ref<PrevizViewportHandle>
}
