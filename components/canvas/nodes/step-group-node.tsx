"use client"

import { Handle, type NodeProps, Position } from "@xyflow/react"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import {
  type PipelineCounts,
  usePipelineCounts,
} from "@/components/canvas/use-pipeline-counts"
import { Badge } from "@/components/ui/badge"
import { Button, ButtonBubble } from "@/components/ui/button"
import { LiveDot } from "@/components/ui/live-dot"
import type { CanvasStepId } from "@/lib/atoms"
import type { StepGroupNodeData } from "@/lib/canvas/build-graph"
import { PauseIcon, PlayIcon, ProceedIcon } from "@/lib/icons"
import {
  DIRECTOR_VIDEO_COUNT,
  MAX_DIRECTOR_FRAMES,
} from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

/** Lock state and status pill text for one pipeline step-group header. */
interface StepGroupStatus {
  isBusy: boolean
  /** True when this step is visually de-emphasized (e.g. "Skip casting" mode). */
  isDimmed: boolean
  isUnlocked: boolean
  statusPill: string | null
}

/** Resolves a step-group header's lock state and status pill from the shared pipeline counts. */
function resolveStepGroupStatus(
  stepId: CanvasStepId,
  counts: PipelineCounts
): StepGroupStatus {
  switch (stepId) {
    case "reference":
      return {
        isBusy: false,
        isDimmed: false,
        isUnlocked: true,
        statusPill: null,
      }
    case "casting":
      return {
        isBusy: counts.castingIsBusy,
        isDimmed: counts.isDirectCast,
        isUnlocked: Boolean(counts.selfieImage || counts.castingRun),
        statusPill: counts.isDirectCast
          ? "SKIPPED"
          : counts.castingRun?.status === "directing"
            ? "DIRECTING"
            : counts.castingRun?.status === "generating"
              ? `${counts.readyVariantsCount}/10`
              : counts.selectedCount > 0
                ? `${counts.selectedCount} SELECTED`
                : null,
      }
    case "sheets":
      return {
        isBusy: counts.sheetsIsBusy,
        isDimmed: false,
        isUnlocked: counts.selectedCount > 0,
        statusPill: counts.sheetsIsBusy
          ? `${counts.readySheetsCount}/${counts.selectedCount}`
          : counts.selectedCount > 0
            ? `${counts.readySheetsCount} READY`
            : null,
      }
    case "scene":
      return {
        isBusy: false,
        isDimmed: false,
        isUnlocked: counts.selectedCount > 0 || Boolean(counts.sceneStillImage),
        statusPill: null,
      }
    case "props":
      return {
        isBusy: false,
        isDimmed: false,
        isUnlocked:
          counts.selectedCount > 0 ||
          Boolean(counts.sceneStillImage) ||
          counts.propCounts.total > 0,
        statusPill:
          counts.propCounts.total > 0
            ? `${counts.propCounts.included}/${counts.propCounts.total} INCLUDED`
            : null,
      }
    case "bursts":
      return {
        isBusy: counts.burstsIsBusy,
        isDimmed: false,
        isUnlocked: Boolean(
          (counts.selectedCount > 0 && counts.sceneStillImage) ||
          counts.burstRun
        ),
        statusPill:
          counts.burstRun?.status === "waiting" ||
          counts.burstRun?.status === "directing"
            ? "STAGING"
            : counts.burstRun?.status === "generating"
              ? `${counts.readyBurstsCount}/6`
              : null,
      }
    case "selects":
      return {
        isBusy: counts.selectsIsBusy,
        isDimmed: false,
        isUnlocked: counts.readyBurstsCount > 0 || counts.selectSets.length > 0,
        statusPill: counts.selectsIsBusy
          ? `ANALYSING ${counts.analysingSelectsCount}`
          : counts.selectedFramesCount > 0
            ? `${counts.selectedFramesCount} SELECTS`
            : null,
      }
    case "director":
      return {
        isBusy: counts.directorIsBusy,
        isDimmed: false,
        isUnlocked:
          counts.selectedFramesCount > 0 || Boolean(counts.directorRun),
        statusPill:
          counts.directorRun?.status === "directing"
            ? "DIRECTING"
            : counts.directorRun?.status === "generating"
              ? `${counts.readyDirectorVideosCount}/${DIRECTOR_VIDEO_COUNT}`
              : counts.directorFramesCount > 0
                ? `${counts.directorFramesCount}/${MAX_DIRECTOR_FRAMES} STILLS`
                : null,
      }
  }
}

/**
 * Container node framing one of the 8 pipeline steps on the React Flow canvas.
 * A large display title carries the hierarchy, a mono status label sits beside
 * it, and a tonal surface (never a border) frames the step. Locked steps dim
 * their title instead of fading the whole group.
 */
export const StepGroupNode = memo(function StepGroupNode({ data }: NodeProps) {
  const { stepId, title } = data as StepGroupNodeData
  const { confirmCastAndProceedToScene, pauseAllBursts, playAllBursts } =
    useCanvasActions()

  const counts = usePipelineCounts()
  const { isBusy, isDimmed, isUnlocked, statusPill } = resolveStepGroupStatus(
    stepId,
    counts
  )

  const isActiveSurface = isUnlocked && !isDimmed

  const canStageSceneFromCasting =
    stepId === "casting" && counts.selectedCount > 0 && !counts.isDirectCast
  const canStageSceneFromSheets =
    stepId === "sheets" &&
    counts.selectedCount > 0 &&
    counts.readySheetsCount === counts.selectedCount

  return (
    <div
      className={cn(
        "relative h-full w-full",
        isActiveSurface ? "studio-group-surface" : "studio-group-locked"
      )}
    >
      {stepId !== "reference" && (
        <Handle
          isConnectable={false}
          position={Position.Left}
          style={{ top: 38 }}
          type="target"
        />
      )}
      {stepId !== "director" && (
        <Handle
          isConnectable={false}
          position={Position.Right}
          style={{ top: 38 }}
          type="source"
        />
      )}

      <div className="flex h-[74px] items-center justify-between gap-4 px-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2
            className={cn(
              "truncate type-display",
              isActiveSurface ? "text-foreground" : "text-muted-foreground"
            )}
          >
            {title}
          </h2>

          {statusPill && (
            <Badge variant="plain">
              {isBusy && <LiveDot />}
              <span>{statusPill}</span>
            </Badge>
          )}
        </div>

        {/* Contextual Group Header Actions */}
        <div className="nodrag nopan flex shrink-0 items-center gap-2">
          {(canStageSceneFromCasting || canStageSceneFromSheets) && (
            <Button onClick={confirmCastAndProceedToScene}>
              <span>Stage scene</span>
              <ButtonBubble>
                <ProceedIcon aria-hidden="true" />
              </ButtonBubble>
            </Button>
          )}

          {stepId === "bursts" && counts.readyBurstsCount > 0 && (
            <div className="flex items-center gap-1">
              <Button
                aria-label="Play all bursts"
                onClick={playAllBursts}
                size="sm"
                variant="secondary"
              >
                <PlayIcon aria-hidden="true" weight="fill" />
                <span>Play</span>
              </Button>
              <Button
                aria-label="Pause all bursts"
                onClick={pauseAllBursts}
                size="sm"
                variant="secondary"
              >
                <PauseIcon aria-hidden="true" weight="fill" />
                <span>Pause</span>
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
})
