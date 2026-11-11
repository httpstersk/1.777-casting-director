"use client"

import { Color } from "three"

import type { PrevizSetPiece } from "@/lib/pipeline/types"

import { PrevizLabel } from "./previz-label"

const DEG_TO_RAD = Math.PI / 180

function shade(color: string, amount: number): string {
  const result = new Color(color)
  result.offsetHSL(0, 0, amount)
  return `#${result.getHexString()}`
}

interface PartProps {
  color: string
  /** Box size. */
  size: [number, number, number]
  /** Box centre in the piece's frame, with y measured from its base. */
  at: [number, number, number]
  opacity?: number
}

function Part({ at, color, opacity, size }: PartProps) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        opacity={opacity ?? 1}
        roughness={1}
        transparent={opacity !== undefined}
      />
    </mesh>
  )
}

/** Four legs under a slab that is `top` thick, standing in the footprint `w` by `d`. */
function Legs({
  color,
  d,
  h,
  inset,
  thickness,
  w,
}: {
  color: string
  d: number
  h: number
  inset: number
  thickness: number
  w: number
}) {
  const leg = Math.min(0.06, w * 0.12, d * 0.12)
  const x = w / 2 - inset - leg / 2
  const z = d / 2 - inset - leg / 2
  return (
    <>
      {([-1, 1] as const).flatMap((sx) =>
        ([-1, 1] as const).map((sz) => (
          <Part
            at={[sx * x, (h - thickness) / 2, sz * z]}
            color={color}
            key={`${sx}${sz}`}
            size={[leg, h - thickness, leg]}
          />
        ))
      )}
    </>
  )
}

function Shape({ piece }: { piece: PrevizSetPiece }) {
  const { depth: d, height: h, width: w } = piece
  const color = piece.color ?? "#6b6b73"
  const dark = shade(color, -0.12)
  const light = shade(color, 0.1)

  switch (piece.kind) {
    case "door": {
      const frame = Math.min(0.08, w * 0.1)
      return (
        <>
          <Part at={[0, h / 2, 0]} color={dark} size={[w, h, d * 0.6]} />
          <Part at={[0, (h - frame) / 2, d * 0.2]} color={color} size={[w - frame * 2, h - frame, d * 0.7]} />
          <mesh position={[w * 0.32, h * 0.48, d * 0.65]}>
            <sphereGeometry args={[Math.max(0.03, w * 0.03), 12, 8]} />
            <meshStandardMaterial color="#d4c27a" metalness={0.6} roughness={0.4} />
          </mesh>
        </>
      )
    }
    case "window": {
      const frame = Math.min(0.06, w * 0.08, h * 0.08)
      return (
        <>
          <Part at={[0, h / 2, 0]} color={light} size={[w, h, d * 0.6]} />
          <Part at={[0, h / 2, d * 0.25]} color="#9fc6e6" opacity={0.75} size={[w - frame * 2, h - frame * 2, d * 0.4]} />
        </>
      )
    }
    case "chair": {
      const seat = Math.min(h * 0.5, 0.5)
      const t = 0.05
      return (
        <>
          <Part at={[0, seat - t / 2, 0]} color={color} size={[w, t, d]} />
          <Part at={[0, (seat + h) / 2, -d / 2 + t / 2]} color={dark} size={[w, h - seat, t]} />
          <Legs color={dark} d={d} h={seat} inset={0.02} thickness={t} w={w} />
        </>
      )
    }
    case "bench": {
      const seat = Math.min(h, 0.5)
      const t = 0.06
      return (
        <>
          <Part at={[0, seat - t / 2, 0]} color={color} size={[w, t, d]} />
          <Part at={[-w / 2 + 0.05, (seat - t) / 2, 0]} color={dark} size={[0.06, seat - t, d * 0.85]} />
          <Part at={[w / 2 - 0.05, (seat - t) / 2, 0]} color={dark} size={[0.06, seat - t, d * 0.85]} />
          {h > seat + 0.1 && (
            <Part at={[0, (seat + h) / 2, -d / 2 + 0.03]} color={dark} size={[w, h - seat, 0.06]} />
          )}
        </>
      )
    }
    case "sofa": {
      const seat = h * 0.45
      const arm = Math.min(0.18, w * 0.12)
      return (
        <>
          <Part at={[0, seat / 2, 0]} color={color} size={[w, seat, d]} />
          <Part at={[0, (seat + h) / 2, -d / 2 + d * 0.15]} color={dark} size={[w, h - seat, d * 0.3]} />
          <Part at={[-w / 2 + arm / 2, seat + (h * 0.2) / 2, 0]} color={dark} size={[arm, h * 0.2, d]} />
          <Part at={[w / 2 - arm / 2, seat + (h * 0.2) / 2, 0]} color={dark} size={[arm, h * 0.2, d]} />
        </>
      )
    }
    case "table":
    case "desk": {
      const t = Math.min(0.06, h * 0.12)
      return (
        <>
          <Part at={[0, h - t / 2, 0]} color={color} size={[w, t, d]} />
          <Legs color={dark} d={d} h={h} inset={0.03} thickness={t} w={w} />
        </>
      )
    }
    case "counter": {
      const t = Math.min(0.05, h * 0.1)
      return (
        <>
          <Part at={[0, (h - t) / 2, 0]} color={dark} size={[w, h - t, d * 0.9]} />
          <Part at={[0, h - t / 2, d * 0.03]} color={light} size={[w, t, d]} />
        </>
      )
    }
    case "shelf": {
      const t = 0.03
      const shelves = Math.max(2, Math.round(h / 0.4))
      return (
        <>
          <Part at={[0, h / 2, -d / 2 + t / 2]} color={dark} size={[w, h, t]} />
          <Part at={[-w / 2 + t / 2, h / 2, 0]} color={color} size={[t, h, d]} />
          <Part at={[w / 2 - t / 2, h / 2, 0]} color={color} size={[t, h, d]} />
          {Array.from({ length: shelves + 1 }, (_, i) => (
            <Part at={[0, (i / shelves) * (h - t) + t / 2, 0]} color={color} key={i} size={[w, t, d]} />
          ))}
        </>
      )
    }
    case "bed": {
      const base = h * 0.5
      return (
        <>
          <Part at={[0, base / 2, 0]} color={dark} size={[w, base, d]} />
          <Part at={[0, base + (h - base) * 0.25, d * 0.04]} color={light} size={[w * 0.96, (h - base) * 0.5, d * 0.92]} />
          <Part at={[0, base + (h - base) * 0.6, -d / 2 + d * 0.12]} color="#e8e8ea" size={[w * 0.7, (h - base) * 0.4, d * 0.18]} />
        </>
      )
    }
    case "plant": {
      const pot = h * 0.3
      return (
        <>
          <mesh position={[0, pot / 2, 0]}>
            <cylinderGeometry args={[w * 0.28, w * 0.22, pot, 16]} />
            <meshStandardMaterial color="#8a5a3c" roughness={1} />
          </mesh>
          <mesh position={[0, pot + (h - pot) / 2, 0]} scale={[1, (h - pot) / w, d / w]}>
            <sphereGeometry args={[w / 2, 16, 12]} />
            <meshStandardMaterial color="#4f8a4f" roughness={1} />
          </mesh>
        </>
      )
    }
    case "lamp": {
      const shadeHeight = h * 0.25
      return (
        <>
          <mesh position={[0, 0.015, 0]}>
            <cylinderGeometry args={[w * 0.35, w * 0.35, 0.03, 16]} />
            <meshStandardMaterial color={dark} roughness={1} />
          </mesh>
          <mesh position={[0, h * 0.4, 0]}>
            <cylinderGeometry args={[0.015, 0.015, h * 0.8, 8]} />
            <meshStandardMaterial color={dark} roughness={1} />
          </mesh>
          <mesh position={[0, h - shadeHeight / 2, 0]}>
            <cylinderGeometry args={[w * 0.25, w * 0.5, shadeHeight, 16]} />
            <meshStandardMaterial color="#f3e7b8" emissive="#f3e7b8" emissiveIntensity={0.25} roughness={1} />
          </mesh>
        </>
      )
    }
    case "sign":
      return (
        <>
          <Part at={[0, h / 2, 0]} color={dark} size={[w, h, d * 0.6]} />
          <Part at={[0, h / 2, d * 0.2]} color={light} size={[w * 0.9, h * 0.8, d * 0.5]} />
        </>
      )
    case "screen":
      return (
        <>
          <Part at={[0, h / 2, 0]} color="#1c1c20" size={[w, h, d]} />
          <Part at={[0, h / 2, d / 2 + 0.002]} color="#2c3c52" size={[w * 0.92, h * 0.88, 0.004]} />
        </>
      )
    case "rug":
      return <Part at={[0, Math.max(h, 0.02) / 2, 0]} color={color} size={[w, Math.max(h, 0.02), d]} />
    case "cylinder":
      return (
        <mesh position={[0, h / 2, 0]} scale={[1, 1, d / w]}>
          <cylinderGeometry args={[w / 2, w / 2, h, 32]} />
          <meshStandardMaterial color={color} roughness={1} />
        </mesh>
      )
    default:
      return <Part at={[0, h / 2, 0]} color={color} size={[w, h, d]} />
  }
}

/** One piece of the room, drawn as what the layout agent called it. Not draggable. */
export function PrevizSetPieceView({ piece }: { piece: PrevizSetPiece }) {
  const elevation = piece.elevation ?? 0
  return (
    <group
      position={[piece.x, elevation, piece.z]}
      rotation={[0, piece.yaw * DEG_TO_RAD, 0]}
    >
      <Shape piece={piece} />
      <PrevizLabel
        size={Math.max(0.18, Math.min(0.5, piece.height * 0.1))}
        text={piece.label}
        y={piece.height + 0.2}
      />
    </group>
  )
}
