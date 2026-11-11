"use client"

import { useFrame } from "@react-three/fiber"
import { useMemo, useRef, useState } from "react"
import { Vector3, type Group } from "three"

import type { PrevizCamera } from "@/lib/pipeline/types"

import { DEG_TO_RAD } from "./previz-math"

const FRUSTUM_DEPTH = 1.6
const ASPECT = 16 / 9
/** Closer than this, the viewer is sitting in the rig, so it is not drawn. */
const HIDE_DISTANCE = 0.8

const scratch = new Vector3()

/**
 * The blocking camera as an object: a small body with a lens, and the 16:9
 * frustum it sees. It looks along its own `-z`, like a three.js camera.
 */
export function PrevizCameraRig({ camera }: { camera: PrevizCamera }) {
  const frustum = useMemo(() => {
    const halfHeight = Math.tan((camera.fov * DEG_TO_RAD) / 2) * FRUSTUM_DEPTH
    const halfWidth = halfHeight * ASPECT
    const z = -FRUSTUM_DEPTH
    const corners = [
      [-halfWidth, halfHeight, z],
      [halfWidth, halfHeight, z],
      [halfWidth, -halfHeight, z],
      [-halfWidth, -halfHeight, z],
    ]
    const points: number[] = []
    for (const [index, corner] of corners.entries()) {
      const next = corners[(index + 1) % corners.length]!
      points.push(0, 0, 0, ...corner, ...corner, ...next)
    }
    return new Float32Array(points)
  }, [camera.fov])

  const group = useRef<Group>(null)
  // Unmounted rather than hidden: three.js raycasts invisible meshes too.
  const [isShown, setIsShown] = useState(true)

  useFrame((state) => {
    const rig = group.current
    if (!rig) return
    rig.getWorldPosition(scratch)
    setIsShown(scratch.distanceTo(state.camera.position) > HIDE_DISTANCE)
  })

  return (
    <group ref={group}>
      {isShown && (
        <>
          <mesh>
            <boxGeometry args={[0.28, 0.2, 0.34]} />
            <meshStandardMaterial color="#20242b" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0, -0.22]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.07, 0.09, 0.12, 16]} />
            <meshStandardMaterial color="#0d0f12" roughness={0.5} />
          </mesh>
          <lineSegments raycast={() => null}>
            <bufferGeometry>
              <bufferAttribute
                args={[frustum, 3]}
                attach="attributes-position"
              />
            </bufferGeometry>
            <lineBasicMaterial color="#f2c14e" toneMapped={false} />
          </lineSegments>
        </>
      )}
    </group>
  )
}
