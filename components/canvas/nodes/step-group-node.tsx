"use client"

import { ArrowUpRight, Pause, Play } from "@phosphor-icons/react"
import { Handle, type NodeProps, Position } from "@xyflow/react"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import {
  type PipelineCounts,
  usePipelineCounts,
} from "@/components/canvas/use-pipeline-counts"
import type { CanvasStepId } from "@/lib/atoms"
import type { StepGroupNodeData } from "@/lib/canvas/build-graph"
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
 * Combines bold oversized grotesque typography with Nothing-style dot-matrix
 * status tags and flat matte surfaces (zero shadows, zero gradients).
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

  const canStageSceneFromCasting =
    stepId === "casting" && counts.selectedCount > 0 && !counts.isDirectCast
  const canStageSceneFromSheets =
    stepId === "sheets" &&
    counts.selectedCount > 0 &&
    counts.readySheetsCount === counts.selectedCount

  return (
    <div
      className={cn(
        "relative h-full w-full transition-opacity duration-200",
        isUnlocked && !isDimmed
          ? "studio-group-surface"
          : "studio-group-locked opacity-60"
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

      {/* Bold Architectural Group Header */}
      <div className="flex h-[74px] items-center justify-between gap-4 border-b border-border px-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2 className="truncate text-[26px] leading-none font-bold tracking-[-0.04em] text-foreground">
            {title}
          </h2>

          {statusPill && (
            <span className="inline-flex items-center gap-1.5 font-dot text-xs tracking-[0.1em] text-muted-foreground uppercase tabular-nums">
              {isBusy && (
                <span
                  aria-hidden="true"
                  className="size-2 animate-pulse rounded-full bg-signal"
                />
              )}
              <span>{statusPill}</span>
            </span>
          )}
        </div>

        {/* Contextual Group Header Actions */}
        <div className="nodrag nopan flex shrink-0 items-center gap-2">
          {(canStageSceneFromCasting || canStageSceneFromSheets) && (
            <button
              className="inline-flex h-9 items-center gap-2 rounded-full bg-foreground pr-1.5 pl-4 text-xs font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.97]"
              onClick={confirmCastAndProceedToScene}
              type="button"
            >
              <span>Stage scene</span>
              <span className="inline-flex size-6 items-center justify-center rounded-full bg-background text-foreground">
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5"
                  weight="bold"
                />
              </span>
            </button>
          )}

          {stepId === "bursts" && counts.readyBurstsCount > 0 && (
            <div className="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-xl bg-secondary">
              <button
                aria-label="Play all bursts"
                className="inline-flex h-8 items-center justify-center gap-1.5 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent"
                onClick={playAllBursts}
                type="button"
              >
                <Play aria-hidden="true" className="size-3" weight="fill" />
                <span>Play</span>
              </button>
              <button
                aria-label="Pause all bursts"
                className="inline-flex h-8 items-center justify-center gap-1.5 px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                onClick={pauseAllBursts}
                type="button"
              >
                <Pause aria-hidden="true" className="size-3" weight="fill" />
                <span>Pause</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
})
