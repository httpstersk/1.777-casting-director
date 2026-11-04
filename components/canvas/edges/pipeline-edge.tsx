"use client"

import { BaseEdge, type EdgeProps, getSmoothStepPath } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo } from "react"

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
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
 * their character sheets. Once unlocked, the stroke is a repeating gradient from
 * the upstream step's hue to the downstream step's hue that flows toward the
 * target (faster and bolder while the downstream step runs). Locked connections
 * stay dimmed and dashed.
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
  const fromStep = edgeData?.fromStep ?? "reference"
  const toStep = edgeData?.toStep ?? "casting"

  const prefersReducedMotion = usePrefersReducedMotion()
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
  } else if (toStep === "props") {
    isAnimated = false
    isUnlocked = selectedVariantNumbers.length > 0 || Boolean(sceneStillImage)
  } else if (toStep === "bursts") {
    isAnimated =
      burstRun?.status === "waiting" ||
      burstRun?.status === "directing" ||
      burstRun?.status === "generating"
    isUnlocked = Boolean(
      (selectedVariantNumbers.length > 0 && sceneStillImage) || burstRun
    )
  } else if (toStep === "selects") {
    isAnimated = Object.values(burstRun?.selects ?? {}).some(
      (set) => set?.status === "generating"
    )
    isUnlocked = Boolean(
      burstRun?.bursts.some((b) => b.status === "ready" && b.videoUrl)
    )
  }

  if (!isUnlocked && !isAnimated) {
    return (
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: "var(--border)",
          strokeDasharray: "4 5",
          strokeWidth: 1.5,
        }}
      />
    )
  }

  const fromHue = EDGE_HUE_BY_STEP[fromStep]
  const toHue = EDGE_HUE_BY_STEP[toStep]
  const gradientId = `edge-gradient-${id}`

  return (
    <>
      <defs>
        <linearGradient
          gradientUnits="userSpaceOnUse"
          id={gradientId}
          spreadMethod="repeat"
          x1={sourceX}
          x2={sourceX + GRADIENT_PERIOD}
          y1={sourceY}
          y2={sourceY}
        >
          <stop offset={0} style={{ stopColor: fromHue }} />
          <stop offset={0.5} style={{ stopColor: toHue }} />
          <stop offset={1} style={{ stopColor: fromHue }} />
          {!prefersReducedMotion && (
            <animateTransform
              attributeName="gradientTransform"
              dur={isAnimated ? "0.9s" : "2.4s"}
              from="0 0"
              repeatCount="indefinite"
              to={`${GRADIENT_PERIOD} 0`}
              type="translate"
            />
          )}
        </linearGradient>
      </defs>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: `url(#${gradientId})`,
          strokeLinecap: "round",
          strokeOpacity: isAnimated ? 1 : 0.6,
          strokeWidth: isAnimated ? 2.5 : 1.5,
        }}
      />
    </>
  )
})

/** Length in canvas pixels of one full fromHue → toHue → fromHue cycle. */
const GRADIENT_PERIOD = 180

const EDGE_HUE_BY_STEP: Record<CanvasStepId, string> = {
  bursts: "var(--edge-bursts)",
  casting: "var(--edge-casting)",
  props: "var(--edge-props)",
  reference: "var(--edge-reference)",
  scene: "var(--edge-scene)",
  selects: "var(--edge-selects)",
  sheets: "var(--edge-sheets)",
}
