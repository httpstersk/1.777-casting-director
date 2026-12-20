import type {
  PrevizCamera,
  PrevizTransform,
  PrevizVec3,
} from "@/lib/pipeline/types"
import type { PrevizObject } from "@/lib/previz/objects"

/** Which gizmo the selected object shows. */
export type PrevizTool = "move" | "rotate" | "scale"

/** Whether gizmo axes follow the world or the object. */
export type PrevizSpace = "local" | "world"

/** The part of a transform gizmo the scene needs to know about. */
export interface PrevizGizmoControls {
  /** Name of the handle under the pointer, or `null`. */
  axis: string | null
  dragging: boolean
  /** Puts the object back where the current drag started. */
  reset: () => void
}

/** Shared by the viewport, the objects, and the gizmo so a click on a handle never counts as a click on the scene. */
export interface PrevizGizmoStatus {
  /** True from the start of a gizmo drag until just after it ends. */
  busy: boolean
  controls: PrevizGizmoControls | null
}

/** Imperative controls the node uses on the viewport's camera and renderer. */
export interface PrevizViewportHandle {
  /** Moves the orbit view so a sphere of `radius` metres around `center` fills it. */
  frame: (center: PrevizVec3, radius: number) => void
  /** The orbit camera as it is now. */
  getView: () => PrevizCamera
  /** True while a model or texture is still loading. */
  isLoading: () => boolean
  setView: (camera: PrevizCamera) => void
  /** Renders `camera` to a JPEG data URI at the blocking-frame size, with editing aids hidden. */
  snapshot: (camera: PrevizCamera) => Promise<string | null>
}

/** Props for the 3D viewport. */
export interface PrevizViewportProps {
  floorDepth: number
  floorWidth: number
  handleRef: React.Ref<PrevizViewportHandle>
  /** True draws built GLB meshes; false draws basic shapes. */
  highFidelity: boolean
  /** The layout's own camera, which the view snaps to when it changes. */
  layoutCamera: PrevizCamera
  objects: readonly PrevizObject[]
  /** True while an object is being dragged. */
  onDragChange: (isDragging: boolean) => void
  /** Reports the dragged object's transform on every frame of a drag, and `null` when it ends. */
  onLiveTransform: (id: string, transform: PrevizTransform | null) => void
  onSelect: (id: string | null) => void
  /** Called after a drag ends with where the object now stands. */
  onTransform: (id: string, transform: PrevizTransform) => void
  selectedId: string | null
  /** True rounds moves, turns, and scales to steps. */
  snap: boolean
  space: PrevizSpace
  tool: PrevizTool
  /** Scroll zooms the orbit camera only while this is true. */
  zoomEnabled: boolean
}

export interface PrevizGizmoStatusRef {
  readonly current: Readonly<PrevizGizmoStatus>
  setBusy: (busy: boolean) => void
  setControls: (controls: PrevizGizmoControls | null) => void
}
