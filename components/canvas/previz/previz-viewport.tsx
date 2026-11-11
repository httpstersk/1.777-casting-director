"use client"

import { Canvas, useThree } from "@react-three/fiber"
import { OrbitControls, useProgress } from "@react-three/drei"
import { useEffect, useImperativeHandle } from "react"
import type { Vector3 } from "three"

import type { PrevizCamera } from "@/lib/pipeline/types"

import { renderPrevizSnapshot } from "./previz-snapshot"
import { PrevizScene } from "./previz-scene"
import type { PrevizViewportHandle, PrevizViewportProps } from "./previz-types"

interface OrbitControlsLike {
  target: Vector3
  update: () => void
}

function toVec3(vector: Vector3) {
  return { x: vector.x, y: vector.y, z: vector.z }
}

/** Exposes the orbit camera and the snapshot renderer, and snaps to the layout's camera when it changes. */
function ViewBridge({
  handleRef,
  layoutCamera,
}: {
  handleRef: PrevizViewportProps["handleRef"]
  layoutCamera: PrevizCamera
}) {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const invalidate = useThree((state) => state.invalidate)
  const controls = useThree((state) => state.controls) as OrbitControlsLike | null

  function setView(view: PrevizCamera) {
    camera.position.set(view.position.x, view.position.y, view.position.z)
    if ("fov" in camera) {
      ;(camera as { fov: number }).fov = view.fov
      ;(camera as { updateProjectionMatrix: () => void }).updateProjectionMatrix()
    }
    if (controls) {
      controls.target.set(view.target.x, view.target.y, view.target.z)
      controls.update()
    } else {
      camera.lookAt(view.target.x, view.target.y, view.target.z)
    }
    invalidate()
  }

  useImperativeHandle(handleRef, () => ({
    getView: () => ({
      fov: "fov" in camera ? (camera as { fov: number }).fov : layoutCamera.fov,
      position: toVec3(camera.position),
      target: controls ? toVec3(controls.target) : layoutCamera.target,
    }),
    isLoading: () => useProgress.getState().active,
    setView,
    snapshot: (view) => {
      const image = renderPrevizSnapshot(gl, scene, view)
      invalidate()
      return image
    },
  }))

  // Controls mount after the first render, so the first fit waits for them.
  useEffect(() => {
    if (controls) setView(layoutCamera)
  }, [controls, layoutCamera])

  return null
}

/**
 * The orbitable 3D world. Renders on demand, so an idle node costs nothing.
 * Orbit with the left button, pan with the right, and scroll to zoom once the
 * node has been clicked into.
 */
export default function PrevizViewport(props: PrevizViewportProps) {
  const { handleRef, layout, zoomEnabled } = props

  return (
    <Canvas
      camera={{
        far: 1000,
        fov: layout.camera.fov,
        near: 0.05,
        position: [
          layout.camera.position.x,
          layout.camera.position.y,
          layout.camera.position.z,
        ],
      }}
      dpr={[1, 2]}
      flat
      frameloop="demand"
      gl={{ antialias: true }}
      onPointerMissed={() => props.onSelect(null)}
    >
      <PrevizScene {...props} />
      <OrbitControls
        enableDamping={false}
        enableZoom={zoomEnabled}
        makeDefault
        maxDistance={150}
        minDistance={0.5}
      />
      <ViewBridge handleRef={handleRef} layoutCamera={layout.camera} />
    </Canvas>
  )
}
