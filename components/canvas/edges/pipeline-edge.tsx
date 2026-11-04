"use client"

import { BaseEdge, type EdgeProps, getSmoothStepPath } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo } from "react"

import {
  burstRunAtom,
  castingRunAtom,
  characterSheetsStateMapAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieImageAtom,
} from "@/lib/atoms"
import type { PipelineEdgeData } from "@/lib/canvas/build-graph"

/**
 * Custom smoothstep edge connecting pipeline steps and selected variants to
 * their character sheets. Animates with `--signal` while the downstream step is
 * actively running, and dims when the connection is still locked.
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
    borderRadius: 16,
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

  const strokeColor = isAnimated
    ? "var(--signal)"
    : isUnlocked
      ? "color-mix(in oklch, var(--foreground) 38%, transparent)"
      : "var(--border)"

  return (
    <BaseEdge
      className={isAnimated ? "canvas-edge-animated" : undefined}
      id={id}
      path={edgePath}
      style={{
        stroke: strokeColor,
        strokeDasharray: !isUnlocked && !isAnimated ? "4 5" : undefined,
        strokeWidth: isAnimated ? 2 : 1.5,
      }}
    />
  )
})
