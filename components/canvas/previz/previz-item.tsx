"use client"

import { type ThreeEvent, useThree } from "@react-three/fiber"
import { useGLTF } from "@react-three/drei"
import {
  Component,
  type ErrorInfo,
  type ReactNode,
  Suspense,
  useMemo,
  useRef,
} from "react"
import { Box3, type Group, Plane, Vector3 } from "three"

import type { PrevizAsset } from "@/lib/pipeline/types"

import { PrevizLabel } from "./previz-label"
import { PrevizMannequin } from "./previz-mannequin"

/**
 * Turns generated meshes to face the viewer at `yaw: 0`. Hunyuan3D's GLBs are
 * assumed to face +z already.
 */
const MODEL_YAW_OFFSET = 0

const FLOOR_PLANE = new Plane(new Vector3(0, 1, 0), 0)

/** An item's world transform: where it stands, which way it faces, and how tall it is. */
export interface PrevizItemTransform {
  height: number
  x: number
  yaw: number
  z: number
}

interface PrevizItemProps {
  /** What stands there: a mesh, a mannequin, or a placeholder. */
  children: ReactNode
  /** Stable id of the asset or extra, used for selection and moves. */
  id: string
  label: string
  floorDepth: number
  floorWidth: number
  isSelected: boolean
  onDragChange: (isDragging: boolean) => void
  onMove: (assetId: string, x: number, z: number) => void
  onSelect: (assetId: string) => void
  transform: PrevizItemTransform
}

interface ModelBoundaryProps {
  children: ReactNode
  fallback: ReactNode
}

/** Falls back to the placeholder when a GLB fails to load or parse. */
class ModelBoundary extends Component<
  ModelBoundaryProps,
  { hasError: boolean }
> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn("Previz model failed to load.", error, info.componentStack)
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children
  }
}

/** Stand-in shown while a mesh builds, or when it failed. */
function Placeholder({
  height,
  kind,
}: {
  height: number
  kind: PrevizAsset["kind"]
}) {
  if (kind === "character") {
    const radius = height * 0.13
    return (
      <mesh position={[0, height / 2, 0]}>
        <capsuleGeometry args={[radius, Math.max(0.01, height - radius * 2), 6, 12]} />
        <meshStandardMaterial color="#9aa0aa" opacity={0.55} roughness={1} transparent />
      </mesh>
    )
  }
  return (
    <mesh position={[0, height / 2, 0]}>
      <boxGeometry args={[height, height, height]} />
      <meshStandardMaterial color="#9aa0aa" opacity={0.55} roughness={1} transparent />
    </mesh>
  )
}

/** The loaded mesh, scaled so a character is `height` tall (a prop's largest side is) and stands on the floor. */
function Model({
  height,
  kind,
  url,
}: {
  height: number
  kind: PrevizAsset["kind"]
  url: string
}) {
  const { scene } = useGLTF(url)

  const { object, offset, scale } = useMemo(() => {
    const clone = scene.clone(true)
    const box = new Box3().setFromObject(clone)
    const size = box.getSize(new Vector3())
    const reference = kind === "character" ? size.y : Math.max(size.x, size.y, size.z)
    const fit = reference > 0 ? height / reference : 1
    const center = box.getCenter(new Vector3())
    return {
      object: clone,
      offset: new Vector3(-center.x * fit, -box.min.y * fit, -center.z * fit),
      scale: fit,
    }
  }, [height, kind, scene])

  return (
    <group position={offset} rotation={[0, MODEL_YAW_OFFSET, 0]} scale={scale}>
      <primitive object={object} />
    </group>
  )
}

/**
 * One character or prop in the world. Click selects it, and dragging slides it
 * across the floor; the move is committed on release so the thread saves once.
 */
export function PrevizItem({
  children,
  id,
  label,
  floorDepth,
  floorWidth,
  isSelected,
  onDragChange,
  onMove,
  onSelect,
  transform,
}: PrevizItemProps) {
  const groupRef = useRef<Group>(null)
  const dragRef = useRef<{ dx: number; dz: number } | null>(null)
  const controls = useThree((state) => state.controls) as {
    enabled: boolean
  } | null
  const invalidate = useThree((state) => state.invalidate)

  const { height, x, yaw, z } = transform

  function floorPoint(event: ThreeEvent<PointerEvent>): Vector3 | null {
    return event.ray.intersectPlane(FLOOR_PLANE, new Vector3())
  }

  function handlePointerDown(event: ThreeEvent<PointerEvent>) {
    event.stopPropagation()
    onSelect(id)
    const group = groupRef.current
    const point = floorPoint(event)
    if (!group || !point) return

    dragRef.current = { dx: group.position.x - point.x, dz: group.position.z - point.z }
    ;(event.target as Element).setPointerCapture(event.pointerId)
    if (controls) controls.enabled = false
    onDragChange(true)
  }

  function handlePointerMove(event: ThreeEvent<PointerEvent>) {
    const drag = dragRef.current
    const group = groupRef.current
    if (!drag || !group) return
    const point = floorPoint(event)
    if (!point) return

    group.position.x = Math.max(
      -floorWidth / 2,
      Math.min(floorWidth / 2, point.x + drag.dx)
    )
    group.position.z = Math.max(
      -floorDepth / 2,
      Math.min(floorDepth / 2, point.z + drag.dz)
    )
    invalidate()
  }

  function handlePointerUp(event: ThreeEvent<PointerEvent>) {
    const group = groupRef.current
    if (!dragRef.current || !group) return
    dragRef.current = null
    ;(event.target as Element).releasePointerCapture(event.pointerId)
    if (controls) controls.enabled = true
    onDragChange(false)

    if (group.position.x !== x || group.position.z !== z) {
      onMove(id, group.position.x, group.position.z)
    }
  }

  return (
    <group
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      position={[x, 0, z]}
      ref={groupRef}
      rotation={[0, (yaw * Math.PI) / 180, 0]}
    >
      {children}

      {isSelected && (
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={{ hideInSnapshot: true }}>
          <ringGeometry args={[Math.max(0.3, height * 0.22), Math.max(0.36, height * 0.22 + 0.06), 40]} />
          <meshBasicMaterial color="#7dd3fc" toneMapped={false} />
        </mesh>
      )}

      <PrevizLabel
        hideInSnapshot
        size={Math.max(0.18, Math.min(0.5, height * 0.12))}
        text={label}
        y={height + 0.25}
      />
    </group>
  )
}

/** Opaque stand-in used when high-fidelity meshes are off. */
function BasicShape({
  height,
  kind,
}: {
  height: number
  kind: PrevizAsset["kind"]
}) {
  if (kind === "character") {
    return <PrevizMannequin color="#8a8f99" height={height} pose="standing" />
  }
  return (
    <mesh position={[0, height / 2, 0]}>
      <boxGeometry args={[height, height, height]} />
      <meshStandardMaterial color="#8a8f99" roughness={1} />
    </mesh>
  )
}

/** The body of a cast member or prop: its mesh, basic shapes when high fidelity is off, or a placeholder while it builds or after it failed. */
export function PrevizAssetBody({
  asset,
  highFidelity,
  height,
}: {
  asset: PrevizAsset
  highFidelity: boolean
  height: number
}) {
  if (!highFidelity) return <BasicShape height={height} kind={asset.kind} />
  const placeholder = <Placeholder height={height} kind={asset.kind} />
  if (!asset.modelUrl) return placeholder
  return (
    <ModelBoundary fallback={placeholder}>
      <Suspense fallback={placeholder}>
        <Model height={height} kind={asset.kind} url={asset.modelUrl} />
      </Suspense>
    </ModelBoundary>
  )
}
