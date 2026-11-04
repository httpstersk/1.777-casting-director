"use client"

import { BaseEdge, type EdgeProps, getSmoothStepPath } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { type CSSProperties, memo } from "react"

import {
  burstRunAtom,
  type CanvasStepId,
  castingRunAtom,
  characterSheetsStateMapAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieImageAtom,
} from "@/lib/atoms"
import type { PipelineEdgeData } from "@/lib/canvas/build-graph"

/**
 * Custom smoothstep edge connecting pipeline steps and selected variants to
 * their character sheets. Tinted with the downstream step's hue: flowing dashes
 * and a traveling dot while that step runs, a gentle breathe once unlocked, and
 * dimmed dashes while still locked.
 */
export const PipelineEdge = memo(function PipelineEdge({
  data,
  id,
  sourcePosition,
  sourceX,
  sourceY,
  targetPosition,
  targetX,
  targetY,
}: EdgeProps) {
  const edgeData = data as PipelineEdgeData | undefined
  const toStep = edgeData?.toStep ?? "casting"

  const selfieImage = useAtomValue(selfieImageAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const sheetsMap = useAtomValue(characterSheetsStateMapAtom)
  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const burstRun = useAtomValue(burstRunAtom)

  const [edgePath] = getSmoothStepPath({
    borderRadius: 24,
    sourcePosition,
    sourceX,
    sourceY,
    targetPosition,
    targetX,
    targetY,
  })

  let isAnimated = false
  let isUnlocked = false

  if (toStep === "casting") {
    isAnimated =
      castingRun?.status === "directing" || castingRun?.status === "generating"
    isUnlocked = Boolean(selfieImage || castingRun)
  } else if (toStep === "sheets") {
    const anySheetPending = selectedVariantNumbers.some(
      (num) => sheetsMap[num]?.status === "pending"
    )
    isAnimated = anySheetPending
    isUnlocked = selectedVariantNumbers.length > 0
  } else if (toStep === "scene") {
    isAnimated = false
    isUnlocked = selectedVariantNumbers.length > 0
  } else if (toStep === "bursts") {
    isAnimated =
      burstRun?.status === "waiting" ||
      burstRun?.status === "directing" ||
      burstRun?.status === "generating"
    isUnlocked = Boolean(
      (selectedVariantNumbers.length > 0 && sceneStillImage) || burstRun
    )
  }

  const hue = EDGE_HUE_BY_STEP[toStep]
  const isIdle = isUnlocked && !isAnimated

  const strokeColor = isAnimated
    ? hue
    : isIdle
      ? `color-mix(in oklch, ${hue} 55%, transparent)`
      : "var(--border)"

  return (
    <>
      <BaseEdge
        className={
          isAnimated
            ? "canvas-edge-animated"
            : isIdle
              ? "canvas-edge-idle"
              : undefined
        }
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeDasharray: !isUnlocked && !isAnimated ? "4 5" : undefined,
          strokeWidth: isAnimated ? 2.5 : 1.5,
        }}
      />
      {isAnimated && (
        <circle
          aria-hidden
          className="canvas-edge-dot"
          fill={hue}
          r={4}
          style={{ "--edge-dot-color": hue } as CSSProperties}
        >
          <animate
            attributeName="r"
            dur="0.8s"
            repeatCount="indefinite"
            values="3;5;3"
          />
          <animateMotion
            dur="1.6s"
            path={edgePath}
            repeatCount="indefinite"
          />
        </circle>
      )}
    </>
  )
})

const EDGE_HUE_BY_STEP: Record<CanvasStepId, string> = {
  bursts: "var(--edge-bursts)",
  casting: "var(--edge-casting)",
  reference: "var(--edge-casting)",
  scene: "var(--edge-scene)",
  sheets: "var(--edge-sheets)",
}
