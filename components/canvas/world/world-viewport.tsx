"use client"

import { OrbitControls, useGLTF } from "@react-three/drei"
import { Canvas, useThree } from "@react-three/fiber"
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark"
import {
  type RefObject,
  Suspense,
  useEffect,
  useImperativeHandle,
  useMemo,
} from "react"
import { PerspectiveCamera, Quaternion, Vector3 } from "three"
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib"

import type { WorldSourceCamera } from "@/lib/pipeline/types"

/** How far ahead of the still's camera the orbit pivot sits. */
const ORBIT_PIVOT_DISTANCE = 2

export interface WorldViewportHandle {
  /** Returns to the camera that matches the scene still. */
  reset: () => void
}

interface WorldViewportProps {
  handleRef: RefObject<WorldViewportHandle | null>
  /** Shown when `view` is `mesh`. */
  meshUrl?: string
  sourceCamera: WorldSourceCamera
  splatUrl: string
  /** `splat` draws the Gaussian splat, `mesh` the textured GLB. */
  view: "mesh" | "splat"
  zoomEnabled: boolean
}

function Mesh({ url }: { url: string }) {
  const { scene } = useGLTF(url)
  return (
    <>
      <ambientLight intensity={2.2} />
      <directionalLight intensity={1.5} position={[4, 8, 6]} />
      <primitive object={scene} />
    </>
  )
}

function Splat({ url }: { url: string }) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)

  const { mesh, spark } = useMemo(() => {
    const spark = new SparkRenderer({ renderer: gl })
    const mesh = new SplatMesh({ url })
    void mesh.initialized.then(() => invalidate())
    return { mesh, spark }
  }, [gl, invalidate, url])

  return (
    <>
      <primitive object={spark} />
      <primitive object={mesh} />
      <SplatCleanup mesh={mesh} spark={spark} />
    </>
  )
}

/** Releases the splat's GPU memory when the node unmounts or the splat changes. */
function SplatCleanup({
  mesh,
  spark,
}: {
  mesh: SplatMesh
  spark: SparkRenderer
}) {
  useEffect(
    () => () => {
      mesh.dispose()
      spark.dispose()
    },
    [mesh, spark]
  )
  return null
}

function View({
  handleRef,
  sourceCamera,
}: Pick<WorldViewportProps, "handleRef" | "sourceCamera">) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const controls = useThree(
    (state) => state.controls
  ) as OrbitControlsImpl | null

  useImperativeHandle(handleRef, () => ({
    reset: () => {
      const [x, y, z] = sourceCamera.position
      const rotation = new Quaternion(...sourceCamera.quaternion)
      camera.position.set(x, y, z)
      camera.quaternion.copy(rotation)
      camera.fov = sourceCamera.verticalFovDegrees
      camera.updateProjectionMatrix()
      const pivot = new Vector3(0, 0, -ORBIT_PIVOT_DISTANCE)
        .applyQuaternion(rotation)
        .add(camera.position)
      if (controls) {
        controls.target.copy(pivot)
        controls.update()
      }
    },
  }))
  return null
}

/** Orbits a Gaussian splat. The camera starts where the scene still was shot. */
export default function WorldViewport({
  handleRef,
  meshUrl,
  sourceCamera,
  splatUrl,
  view,
  zoomEnabled,
}: WorldViewportProps) {
  const [x, y, z] = sourceCamera.position
  const initialTarget = useMemo(
    () =>
      new Vector3(0, 0, -ORBIT_PIVOT_DISTANCE)
        .applyQuaternion(new Quaternion(...sourceCamera.quaternion))
        .add(new Vector3(x, y, z))
        .toArray() as [number, number, number],
    [sourceCamera.quaternion, x, y, z]
  )

  return (
    <Canvas
      camera={{
        far: 200,
        fov: sourceCamera.verticalFovDegrees,
        near: 0.05,
        position: [x, y, z],
        quaternion: sourceCamera.quaternion,
      }}
      frameloop="always"
      gl={{ antialias: false }}
      resize={{ offsetSize: true }}
    >
      {view === "mesh" && meshUrl ? (
        <Suspense fallback={null}>
          <Mesh url={meshUrl} />
        </Suspense>
      ) : (
        <Splat url={splatUrl} />
      )}
      <OrbitControls
        enableDamping
        enableZoom={zoomEnabled}
        makeDefault
        target={initialTarget}
      />
      <View handleRef={handleRef} sourceCamera={sourceCamera} />
    </Canvas>
  )
}
