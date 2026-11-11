"use client"

import { TransformControls } from "@react-three/drei"
import type { RefObject } from "react"
import type { Group } from "three"

import type { PrevizTransform } from "@/lib/pipeline/types"
import type { PrevizObject } from "@/lib/previz/objects"
import { sanitizeTransform } from "@/lib/previz/transform"

import {
  DEG_TO_RAD,
  readTransform,
  SNAP_DEGREES,
  SNAP_METRES,
  SNAP_SCALE,
} from "./previz-math"
import type {
  PrevizGizmoControls,
  PrevizGizmoStatusRef,
  PrevizSpace,
  PrevizTool,
} from "./previz-types"

interface PrevizGizmoProps {
  group: RefObject<Group | null>
  object: PrevizObject
  onCommit: () => void
  onDraggingChange: (isDragging: boolean) => void
  onLiveTransform: (transform: PrevizTransform) => void
  snap: boolean
  space: PrevizSpace
  status: PrevizGizmoStatusRef
  tool: PrevizTool
}

/** Axis handles on the selected object: arrows, rings, or scale boxes, depending on the tool. */
export function PrevizGizmo({
  group,
  object,
  onCommit,
  onDraggingChange,
  onLiveTransform,
  snap,
  space,
  status,
  tool,
}: PrevizGizmoProps) {
  const isCamera = object.kind === "camera"

  function handleChange() {
    const target = group.current
    if (!target) return
    const next = sanitizeTransform(
      readTransform(target),
      object.scaleMode,
      object.transform
    )
    if (object.scaleMode === "uniform") {
      target.scale.set(next.scale.x, next.scale.y, next.scale.z)
    }
    onLiveTransform(next)
  }

  return (
    <TransformControls
      mode={tool === "move" ? "translate" : tool}
      object={group as RefObject<Group>}
      onMouseDown={() => {
        status.current.busy = true
        onDraggingChange(true)
      }}
      onMouseUp={() => {
        onCommit()
        onDraggingChange(false)
        // The click that follows the release must still see the gizmo as busy.
        setTimeout(() => {
          status.current.busy = false
        }, 0)
      }}
      onObjectChange={handleChange}
      ref={(controls) => {
        status.current.controls = controls as PrevizGizmoControls | null
        return () => {
          status.current.controls = null
        }
      }}
      rotationSnap={snap ? SNAP_DEGREES * DEG_TO_RAD : null}
      scaleSnap={snap ? SNAP_SCALE : null}
      showZ={!(isCamera && tool === "rotate")}
      size={0.85}
      space={space}
      translationSnap={snap ? SNAP_METRES : null}
    />
  )
}
