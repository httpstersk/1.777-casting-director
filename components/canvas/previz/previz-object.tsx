"use client"

import { type ThreeEvent, useThree } from "@react-three/fiber"
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react"
import {
  BoxGeometry,
  EdgesGeometry,
  type Group,
  Plane,
  Vector3,
  type WebGLRenderer,
} from "three"

import type { PrevizTransform, PrevizVec3 } from "@/lib/pipeline/types"
import type { PrevizObject } from "@/lib/previz/objects"
import {
  cameraToTransform,
  sanitizeTransform,
  transformToCamera,
} from "@/lib/previz/transform"

import { PrevizGizmo } from "./previz-gizmo"
import { PrevizLabel } from "./previz-label"
import {
  applyTransform,
  DEG_TO_RAD,
  readTransform,
  SNAP_METRES,
  snapTo,
} from "./previz-math"
import type {
  PrevizGizmoStatusRef,
  PrevizSpace,
  PrevizTool,
} from "./previz-types"

/** Pixels the pointer must travel before a press becomes a drag, so a click never nudges. */
const DRAG_THRESHOLD_PX = 3

const SELECTED_COLOR = "#7dd3fc"
const HOVER_COLOR = "#e4e4e7"

const NOOP_RAYCAST = () => null
const FLOOR_UP = new Vector3(0, 1, 0)
const FLOOR_PLANE = new Plane()
const FLOOR_HIT = new Vector3()
const UNIT_BOX_EDGES = (() => {
  const box = new BoxGeometry(1, 1, 1)
  const edges = new EdgesGeometry(box)
  box.dispose()
  return edges
})()

function setCanvasCursor(gl: WebGLRenderer, cursor: string): void {
  gl.domElement.style.cursor = cursor
}

function setControlsEnabled(
  controls: { enabled: boolean } | null,
  enabled: boolean
): void {
  if (controls) controls.enabled = enabled
}

interface DragState {
  active: boolean
  dx: number
  dz: number
  onKey: (event: KeyboardEvent) => void
  release: () => void
  startPosition: Vector3
  startX: number
  startY: number
}

interface PrevizObjectViewProps {
  /** What stands there: a mesh, a mannequin, a set piece, or the camera rig. */
  children: ReactNode
  floorDepth: number
  floorWidth: number
  isSelected: boolean
  object: PrevizObject
  onDragChange: (isDragging: boolean) => void
  onLiveTransform: (id: string, transform: PrevizTransform | null) => void
  onSelect: (id: string) => void
  onTransform: (id: string, transform: PrevizTransform) => void
  snap: boolean
  space: PrevizSpace
  status: PrevizGizmoStatusRef
  tool: PrevizTool
}

/** Wireframe box around an object's laid-out bounds; it scales with the object. */
function BoundsOutline({
  color,
  pivot,
  size,
}: {
  color: string
  pivot: PrevizObject["pivot"]
  size: PrevizVec3
}) {
  return (
    <lineSegments
      dispose={null}
      geometry={UNIT_BOX_EDGES}
      position={[0, pivot === "base" ? size.y / 2 : 0, 0]}
      raycast={NOOP_RAYCAST}
      renderOrder={9}
      scale={[size.x, size.y, size.z]}
      userData={{ hideInSnapshot: true }}
    >
      <lineBasicMaterial color={color} depthTest={false} toneMapped={false} />
    </lineSegments>
  )
}

/**
 * One selectable thing in the world. A click selects it. People and props
 * (and anything already selected) slide across the floor when dragged, and the
 * gizmo handles transform the selected object on every axis. A drag commits on
 * release, so the thread saves once and undo takes one step.
 */
export function PrevizObjectView({
  children,
  floorDepth,
  floorWidth,
  isSelected,
  object,
  onDragChange,
  onLiveTransform,
  onSelect,
  onTransform,
  snap,
  space,
  status,
  tool,
}: PrevizObjectViewProps) {
  const groupRef = useRef<Group>(null)
  const dragRef = useRef<DragState | null>(null)
  const [isHovered, setIsHovered] = useState(false)
  const [isMoving, setIsMoving] = useState(false)
  const controls = useThree((state) => state.controls) as {
    enabled: boolean
  } | null
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)

  const { id, kind, label, pivot, size, transform } = object

  const cleanupOnUnmount = useEffectEvent(() => {
    setCanvasCursor(gl, "")
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    window.removeEventListener("keydown", drag.onKey)
    drag.release()
    setControlsEnabled(controls, true)
    if (drag.active) {
      onDragChange(false)
      onLiveTransform(id, null)
    }
  })

  useEffect(() => () => cleanupOnUnmount(), [])
  const { position, rotation, scale } = transform
  const slidesWhenUnselected =
    kind === "character" || kind === "extra" || kind === "prop"

  const topOffset = (pivot === "base" ? size.y : size.y / 2) * scale.y
  const labelHeight = size.y * scale.y

  function setCursor(cursor: string) {
    setCanvasCursor(gl, cursor)
  }

  function isGizmoActive(): boolean {
    return status.current.busy || status.current.controls?.axis != null
  }

  /** Finishes the object's own drag; `commit` false puts the object back. */
  function finishDrag(commit: boolean) {
    const drag = dragRef.current
    const group = groupRef.current
    if (!drag) return
    dragRef.current = null
    window.removeEventListener("keydown", drag.onKey)
    drag.release()
    setControlsEnabled(controls, true)
    if (!drag.active || !group) return

    setIsMoving(false)
    onDragChange(false)
    onLiveTransform(id, null)
    if (commit) commitFromGroup(group)
    else group.position.copy(drag.startPosition)
    invalidate()
  }

  /** Sends the group's pose out as the object's new transform, after fixing it up the way storage will. */
  function commitFromGroup(group: Group) {
    const sanitized = sanitizeTransform(
      readTransform(group),
      object.scaleMode,
      transform
    )
    const next =
      object.source.type === "camera"
        ? cameraToTransform(transformToCamera(sanitized, object.source.camera))
        : sanitized
    applyTransform(group, next)
    onTransform(id, next)
  }

  function floorPoint(event: ThreeEvent<PointerEvent>, y: number) {
    return event.ray.intersectPlane(FLOOR_PLANE.set(FLOOR_UP, -y), FLOOR_HIT)
  }

  function handlePointerDown(event: ThreeEvent<PointerEvent>) {
    if (event.button !== 0 || isGizmoActive()) return
    if (!slidesWhenUnselected && !isSelected) return
    event.stopPropagation()
    onSelect(id)

    const group = groupRef.current
    if (!group) return
    const point = floorPoint(event, group.position.y)
    if (!point) return

    const target = event.target as Element
    target.setPointerCapture(event.pointerId)
    const drag: DragState = {
      active: false,
      dx: group.position.x - point.x,
      dz: group.position.z - point.z,
      onKey: (keyEvent) => {
        if (keyEvent.key === "Escape") finishDrag(false)
      },
      release: () => {
        if (target.hasPointerCapture(event.pointerId)) {
          target.releasePointerCapture(event.pointerId)
        }
      },
      startPosition: group.position.clone(),
      startX: event.clientX,
      startY: event.clientY,
    }
    dragRef.current = drag
    window.addEventListener("keydown", drag.onKey)
    setControlsEnabled(controls, false)
  }

  function handlePointerMove(event: ThreeEvent<PointerEvent>) {
    const drag = dragRef.current
    const group = groupRef.current
    if (!drag || !group) return

    if (!drag.active) {
      const travelled = Math.hypot(
        event.clientX - drag.startX,
        event.clientY - drag.startY
      )
      if (travelled < DRAG_THRESHOLD_PX) return
      drag.active = true
      setIsMoving(true)
      onDragChange(true)
    }

    const point = floorPoint(event, group.position.y)
    if (!point) return
    const constrain = (value: number, size: number) =>
      Math.max(
        -size / 2,
        Math.min(size / 2, snap ? snapTo(value, SNAP_METRES) : value)
      )
    group.position.x = constrain(point.x + drag.dx, floorWidth)
    group.position.z = constrain(point.z + drag.dz, floorDepth)
    invalidate()
    onLiveTransform(id, readTransform(group))
  }

  function handleClick(event: ThreeEvent<MouseEvent>) {
    if (status.current.busy) return
    event.stopPropagation()
    onSelect(id)
  }

  function handleGizmoDragChange(isDragging: boolean) {
    setIsMoving(isDragging)
    onDragChange(isDragging)
    if (!isDragging) onLiveTransform(id, null)
  }

  return (
    <>
      <group
        onClick={handleClick}
        onLostPointerCapture={() => finishDrag(false)}
        onPointerCancel={() => finishDrag(false)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerOut={() => {
          setIsHovered(false)
          setCursor("")
        }}
        onPointerOver={(event) => {
          event.stopPropagation()
          setIsHovered(true)
          setCursor("pointer")
        }}
        onPointerUp={() => finishDrag(true)}
        position={[position.x, position.y, position.z]}
        ref={groupRef}
        rotation={[
          rotation.x * DEG_TO_RAD,
          rotation.y * DEG_TO_RAD,
          rotation.z * DEG_TO_RAD,
          "YXZ",
        ]}
        scale={[scale.x, scale.y, scale.z]}
        userData={{ hideInSnapshot: kind === "camera" }}
      >
        {children}
        {(isSelected || isHovered) && (
          <BoundsOutline
            color={isSelected ? SELECTED_COLOR : HOVER_COLOR}
            pivot={pivot}
            size={size}
          />
        )}
      </group>

      {isSelected && (
        <PrevizGizmo
          group={groupRef}
          object={object}
          onCommit={() => {
            const group = groupRef.current
            if (group) commitFromGroup(group)
          }}
          onDraggingChange={handleGizmoDragChange}
          onLiveTransform={(next) => onLiveTransform(id, next)}
          snap={snap}
          space={space}
          status={status}
          tool={tool}
        />
      )}

      <group
        position={[position.x, position.y + topOffset + 0.25, position.z]}
        visible={!isMoving}
      >
        <PrevizLabel
          hideInSnapshot={kind !== "set"}
          size={Math.max(0.18, Math.min(0.5, labelHeight * 0.11))}
          text={label}
          y={0}
        />
      </group>
    </>
  )
}
