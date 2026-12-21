"use client"

import { Canvas, type RootState, useThree } from "@react-three/fiber"
import { OrbitControls, useProgress } from "@react-three/drei"
import { useEffect, useImperativeHandle, useState } from "react"
import type { Vector3 } from "three"

import type { PrevizCamera, PrevizVec3 } from "@/lib/pipeline/types"

import { renderPrevizSnapshot } from "./previz-snapshot"
import { PrevizScene } from "./previz-scene"
import type {
  PrevizGizmoStatus,
  PrevizGizmoStatusRef,
  PrevizViewportProps,
} from "./previz-types"

interface OrbitControlsLike {
  target: Vector3
  update: () => void
}

function toVec3(vector: Vector3) {
  return { x: vector.x, y: vector.y, z: vector.z }
}

function setOrbitView(
  camera: RootState["camera"],
  controls: OrbitControlsLike | null,
  view: PrevizCamera
) {
  camera.position.set(view.position.x, view.position.y, view.position.z)
  if ("fov" in camera) {
    camera.fov = view.fov
    camera.updateProjectionMatrix()
  }
  if (controls) {
    controls.target.set(view.target.x, view.target.y, view.target.z)
    controls.update()
  } else {
    camera.lookAt(view.target.x, view.target.y, view.target.z)
  }
}

function createGizmoStatus(): PrevizGizmoStatusRef {
  const current: PrevizGizmoStatus = { busy: false, controls: null }
  return {
    current,
    setBusy: (busy) => {
      current.busy = busy
    },
    setControls: (controls) => {
      current.controls = controls
    },
  }
}

async function runSnapshot(
  gl: Parameters<typeof renderPrevizSnapshot>[0],
  scene: Parameters<typeof renderPrevizSnapshot>[1],
  view: Parameters<typeof renderPrevizSnapshot>[2],
  invalidate: () => void
): Promise<string | null> {
  try {
    return await renderPrevizSnapshot(gl, scene, view)
  } finally {
    invalidate()
  }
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
  const controls = useThree(
    (state) => state.controls
  ) as OrbitControlsLike | null

  useImperativeHandle(
    handleRef,
    () => {
      function setView(view: PrevizCamera) {
        setOrbitView(camera, controls, view)
        invalidate()
      }

      /** Keeps the view direction and moves the orbit target onto `center`, backing off until the sphere fits. */
      function frame(center: PrevizVec3, radius: number) {
        const fov =
          "fov" in camera ? (camera as { fov: number }).fov : layoutCamera.fov
        const distance = Math.max(
          1.2,
          (radius / Math.tan((fov * Math.PI) / 360)) * 1.25
        )
        const target = controls?.target ?? { x: 0, y: 0, z: 0 }
        const dx = camera.position.x - target.x
        const dy = camera.position.y - target.y
        const dz = camera.position.z - target.z
        const length = Math.hypot(dx, dy, dz) || 1
        setView({
          fov,
          position: {
            x: center.x + (dx / length) * distance,
            y: center.y + (dy / length) * distance,
            z: center.z + (dz / length) * distance,
          },
          target: center,
        })
      }

      return {
        frame,
        getView: () => ({
          fov:
            "fov" in camera
              ? (camera as { fov: number }).fov
              : layoutCamera.fov,
          position: toVec3(camera.position),
          target: controls ? toVec3(controls.target) : layoutCamera.target,
        }),
        isLoading: () => useProgress.getState().active,
        setView,
        snapshot: (view) => runSnapshot(gl, scene, view, invalidate),
      }
    },
    [camera, controls, gl, invalidate, layoutCamera, scene]
  )

  // Controls mount after the first render, so the first fit waits for them.
  useEffect(() => {
    if (!controls) return
    setOrbitView(camera, controls, layoutCamera)
    invalidate()
  }, [camera, controls, invalidate, layoutCamera])

  return null
}

/**
 * The orbitable 3D world. Renders on demand, so an idle node costs nothing.
 * Orbit with the left button, pan with the right, and scroll to zoom once the
 * node has been clicked into. Click an object to select it and transform it.
 */
export default function PrevizViewport(props: PrevizViewportProps) {
  const { handleRef, layoutCamera, onSelect, zoomEnabled } = props
  const [status] = useState(createGizmoStatus)

  return (
    <Canvas
      camera={{
        far: 1000,
        fov: layoutCamera.fov,
        near: 0.05,
        position: [
          layoutCamera.position.x,
          layoutCamera.position.y,
          layoutCamera.position.z,
        ],
      }}
      dpr={[1, 2]}
      flat
      frameloop="demand"
      gl={{ antialias: true }}
      resize={{ offsetSize: true }}
      onPointerMissed={() => {
        if (!status.current.busy) onSelect(null)
      }}
    >
      <PrevizScene
        floorDepth={props.floorDepth}
        floorWidth={props.floorWidth}
        highFidelity={props.highFidelity}
        objects={props.objects}
        onDragChange={props.onDragChange}
        onLiveTransform={props.onLiveTransform}
        onSelect={onSelect}
        onTransform={props.onTransform}
        selectedId={props.selectedId}
        snap={props.snap}
        space={props.space}
        status={status}
        tool={props.tool}
      />
      <OrbitControls
        enableDamping={false}
        enableZoom={zoomEnabled}
        makeDefault
        maxDistance={150}
        minDistance={0.5}
      />
      <ViewBridge handleRef={handleRef} layoutCamera={layoutCamera} />
    </Canvas>
  )
}
