"use client"

import { BaseEdge, type EdgeProps, getSmoothStepPath } from "@xyflow/react"
import { memo } from "react"

import { usePipelineCounts } from "@/components/canvas/use-pipeline-counts"
import type { PipelineEdgeData } from "@/lib/canvas/build-graph"
import { resolveEdgeUnlocked, resolveStepBusy } from "@/lib/canvas/step-status"

/**
 * Custom smoothstep edge connecting pipeline steps and selected variants to
 * their character sheets. Edges cross the dark frame, so all three states are
 * white at rising alpha: locked connections are faint and dashed, unlocked
 * ones are a solid line, and an edge feeding a running step brightens and
 * flows toward its target.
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
  const fromStep = edgeData?.fromStep
  const toStep = edgeData?.toStep ?? "casting"

  const counts = usePipelineCounts()
  const isAnimated = resolveStepBusy(toStep, counts)
  const isUnlocked = resolveEdgeUnlocked(toStep, counts, fromStep)

  const [edgePath] = getSmoothStepPath({
    borderRadius: 24,
    sourcePosition,
    sourceX,
    sourceY,
    targetPosition,
    targetX,
    targetY,
  })

  if (isAnimated) {
    return (
      <BaseEdge
        className="canvas-edge-flow"
        id={id}
        path={edgePath}
        style={{
          stroke: "var(--edge-active)",
          strokeDasharray: "6 6",
          strokeLinecap: "round",
          strokeWidth: 2,
        }}
      />
    )
  }

  return (
    <BaseEdge
      id={id}
      path={edgePath}
      style={
        isUnlocked
          ? { stroke: "var(--edge-linked)", strokeWidth: 1.5 }
          : {
              stroke: "var(--edge-idle)",
              strokeDasharray: "4 5",
              strokeWidth: 1.5,
            }
      }
    />
  )
})
