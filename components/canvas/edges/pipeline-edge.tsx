"use client"

import { BaseEdge, type EdgeProps, getSmoothStepPath } from "@xyflow/react"
import { memo } from "react"

import {
  type PipelineCounts,
  usePipelineCounts,
} from "@/components/canvas/use-pipeline-counts"
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
import type { CanvasStepId } from "@/lib/atoms"
import type { PipelineEdgeData } from "@/lib/canvas/build-graph"

/** Length in canvas pixels of one full fromHue → toHue → fromHue cycle. */
const GRADIENT_PERIOD = 180

const EDGE_HUE_BY_STEP: Record<CanvasStepId, string> = {
  bursts: "var(--edge-bursts)",
  casting: "var(--edge-casting)",
  director: "var(--edge-director)",
  props: "var(--edge-props)",
  reference: "var(--edge-reference)",
  scene: "var(--edge-scene)",
  selects: "var(--edge-selects)",
  sheets: "var(--edge-sheets)",
}

/** Whether an edge should animate (its downstream step is actively running) and is reachable. */
interface PipelineEdgeStatus {
  isAnimated: boolean
  isUnlocked: boolean
}

/** Resolves an edge's animation/lock state from the step it flows into. */
function resolveEdgeStatus(
  toStep: CanvasStepId,
  counts: PipelineCounts
): PipelineEdgeStatus {
  switch (toStep) {
    case "reference":
      return { isAnimated: false, isUnlocked: false }
    case "casting":
      return {
        isAnimated: counts.castingIsBusy,
        isUnlocked: Boolean(counts.selfieImage || counts.castingRun),
      }
    case "sheets":
      return {
        isAnimated: counts.sheetsIsBusy,
        isUnlocked: counts.selectedCount > 0,
      }
    case "scene":
      return { isAnimated: false, isUnlocked: counts.selectedCount > 0 }
    case "props":
      return {
        isAnimated: false,
        isUnlocked: counts.selectedCount > 0 || Boolean(counts.sceneStillImage),
      }
    case "bursts":
      return {
        isAnimated: counts.burstsIsBusy,
        isUnlocked: Boolean(
          (counts.selectedCount > 0 && counts.sceneStillImage) ||
          counts.burstRun
        ),
      }
    case "selects":
      return {
        isAnimated: counts.selectsIsBusy,
        isUnlocked: counts.readyBurstsCount > 0,
      }
    case "director":
      return {
        isAnimated: counts.directorIsBusy,
        isUnlocked:
          counts.selectedFramesCount > 0 || Boolean(counts.directorRun),
      }
  }
}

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
  const counts = usePipelineCounts()
  const { isAnimated, isUnlocked } = resolveEdgeStatus(toStep, counts)

  const [edgePath] = getSmoothStepPath({
    borderRadius: 24,
    sourcePosition,
    sourceX,
    sourceY,
    targetPosition,
    targetX,
    targetY,
  })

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
