"use client"

import { useGLTF } from "@react-three/drei"
import {
  Component,
  type ErrorInfo,
  type ReactNode,
  Suspense,
  useMemo,
} from "react"
import { Box3, Vector3 } from "three"

import type { PrevizAsset } from "@/lib/pipeline/types"

import { PrevizMannequin } from "./previz-mannequin"

/**
 * Turns generated meshes to face the viewer at `yaw: 0`. Hunyuan3D's GLBs are
 * assumed to face +z already.
 */
const MODEL_YAW_OFFSET = 0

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
