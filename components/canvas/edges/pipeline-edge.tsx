"use client"

import { BaseEdge, type EdgeProps, getSmoothStepPath } from "@xyflow/react"
import { memo } from "react"

import {
  type PipelineCounts,
  usePipelineCounts,
} from "@/components/canvas/use-pipeline-counts"
import type { CanvasStepId } from "@/lib/atoms"
import type { PipelineEdgeData } from "@/lib/canvas/build-graph"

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
    case "previz":
      return {
        isAnimated: counts.previzIsBusy,
        isUnlocked: Boolean(
          (counts.selectedCount > 0 && counts.sceneStillImage) ||
          counts.previzState
        ),
      }
    case "world":
      return {
        isAnimated: counts.worldIsBusy,
        isUnlocked: Boolean(counts.sceneStillImage || counts.worldState),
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
    case "shotList":
      if (counts.isStoryboardDisabled) {
        return { isAnimated: false, isUnlocked: false }
      }
      return {
        isAnimated: counts.shotListIsBusy,
        isUnlocked: counts.selectedFramesCount > 0 || counts.shotCount > 0,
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
  const toStep = edgeData?.toStep ?? "casting"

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
