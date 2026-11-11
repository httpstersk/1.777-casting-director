"use client"

import type { PrevizPose } from "@/lib/pipeline/types"

interface PrevizMannequinProps {
  color: string
  /** Standing height in metres. */
  height: number
  pose: PrevizPose
}

const SKIN = "#c9ccd2"

/** A limb or torso: a capsule between two points, in the figure's local frame. */
function Limb({
  color,
  from,
  radius,
  to,
}: {
  color: string
  from: [number, number, number]
  radius: number
  to: [number, number, number]
}) {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const dz = to[2] - from[2]
  const length = Math.hypot(dx, dy, dz)
  const midpoint: [number, number, number] = [
    (from[0] + to[0]) / 2,
    (from[1] + to[1]) / 2,
    (from[2] + to[2]) / 2,
  ]
  // A capsule lies along +y; tilt it onto the segment.
  const tiltX = Math.atan2(dz, Math.hypot(dx, dy))
  const tiltZ = -Math.atan2(dx, dy)

  return (
    <mesh position={midpoint} rotation={[tiltX, 0, tiltZ]}>
      <capsuleGeometry args={[radius, Math.max(0.001, length - radius * 2), 4, 10]} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  )
}

/**
 * A plain jointed figure for a person who is in the scene but not in the cast.
 * It faces +z, with a small nose so its direction reads from any angle.
 */
export function PrevizMannequin({ color, height, pose }: PrevizMannequinProps) {
  const h = height
  const seated = pose === "sitting"
  const hipY = seated ? 0.27 * h : 0.5 * h
  const shoulderY = seated ? 0.57 * h : 0.8 * h
  const headY = seated ? 0.69 * h : 0.93 * h
  const headRadius = 0.065 * h
  const limb = 0.04 * h
  const armRadius = 0.028 * h
  const hipX = 0.05 * h
  const shoulderX = 0.12 * h
  const kneeZ = 0.24 * h

  return (
    <group>
      <mesh position={[0, headY, 0]}>
        <sphereGeometry args={[headRadius, 20, 16]} />
        <meshStandardMaterial color={SKIN} roughness={0.9} />
      </mesh>
      <mesh position={[0, headY - 0.01 * h, headRadius]}>
        <sphereGeometry args={[headRadius * 0.22, 10, 8]} />
        <meshStandardMaterial color={SKIN} roughness={0.9} />
      </mesh>
      <Limb color={SKIN} from={[0, shoulderY, 0]} radius={0.02 * h} to={[0, headY - headRadius, 0]} />
      <Limb color={color} from={[0, hipY, 0]} radius={0.085 * h} to={[0, shoulderY - 0.02 * h, 0]} />

      {([-1, 1] as const).map((side) =>
        seated ? (
          <group key={side}>
            <Limb color={color} from={[side * hipX, hipY, 0]} radius={limb} to={[side * hipX, hipY, kneeZ]} />
            <Limb color={color} from={[side * hipX, hipY - 0.01 * h, kneeZ]} radius={limb * 0.85} to={[side * hipX, 0.03 * h, kneeZ]} />
            <Limb color={color} from={[side * shoulderX, shoulderY - 0.02 * h, 0]} radius={armRadius} to={[side * shoulderX, hipY + 0.12 * h, 0.02 * h]} />
            <Limb color={SKIN} from={[side * shoulderX, hipY + 0.12 * h, 0.02 * h]} radius={armRadius * 0.9} to={[side * shoulderX * 0.8, hipY + 0.1 * h, 0.16 * h]} />
          </group>
        ) : (
          <group key={side}>
            <Limb color={color} from={[side * hipX, hipY, 0]} radius={limb} to={[side * hipX, 0.04 * h, 0]} />
            <Limb color={color} from={[side * shoulderX, shoulderY - 0.02 * h, 0]} radius={armRadius} to={[side * (shoulderX + 0.02 * h), 0.5 * h, 0]} />
          </group>
        )
      )}
    </group>
  )
}
