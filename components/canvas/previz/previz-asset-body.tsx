"use client"

import { useGLTF } from "@react-three/drei"
import {
  Component,
  type ErrorInfo,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
} from "react"
import { Box3, type Material, type Mesh, type Object3D, Vector3 } from "three"

import type { PrevizAsset } from "@/lib/pipeline/types"

import { PrevizMannequin } from "./previz-mannequin"

function disposeMaterial(material: Material): void {
  for (const value of Object.values(material)) {
    if (value && typeof value === "object" && "isTexture" in value) {
      ;(value as { dispose: () => void }).dispose()
    }
  }
  material.dispose()
}

function disposeObject3D(root: Object3D): void {
  root.traverse((child) => {
    const mesh = child as Mesh
    mesh.geometry?.dispose()
    if (Array.isArray(mesh.material)) {
      for (const material of mesh.material) disposeMaterial(material)
    } else if (mesh.material) {
      disposeMaterial(mesh.material)
    }
  })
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

  const { center, minY, object, reference } = useMemo(() => {
    const clone = scene.clone(true)
    const box = new Box3().setFromObject(clone)
    const size = box.getSize(new Vector3())
    const refSize =
      kind === "character" ? size.y : Math.max(size.x, size.y, size.z)
    return {
      center: box.getCenter(new Vector3()),
      minY: box.min.y,
      object: clone,
      reference: refSize,
    }
  }, [kind, scene])

  useEffect(() => {
    return () => {
      disposeObject3D(object)
      useGLTF.clear(url)
    }
  }, [object, url])

  const scale = reference > 0 ? height / reference : 1

  return (
    <group
      position={[-center.x * scale, -minY * scale, -center.z * scale]}
      scale={scale}
    >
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
    <ModelBoundary fallback={placeholder} key={asset.modelUrl}>
      <Suspense fallback={placeholder}>
        <Model height={height} kind={asset.kind} url={asset.modelUrl} />
      </Suspense>
    </ModelBoundary>
  )
}
