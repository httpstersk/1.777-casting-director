"use client"

import { Handle, type NodeProps, Position } from "@xyflow/react"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import {
  type PipelineCounts,
  usePipelineCounts,
} from "@/components/canvas/use-pipeline-counts"
import { Badge } from "@/components/ui/badge"
import {
  StepAction,
  StepActionBar,
} from "@/components/canvas/step-action/step-action"
import { Spinner } from "@/components/ui/spinner"
import type { CanvasStepId } from "@/lib/atoms"
import type { StepGroupNodeData } from "@/lib/canvas/build-graph"
import {
  GROUP_HEADER_OFFSET_Y,
  hasStepFooter,
  STEP_FOOTER_ACTION_HEIGHT,
} from "@/lib/canvas/layout"
import { PauseIcon, PlayIcon, ProceedIcon } from "@/lib/icons"
import {
  BURST_VIDEO_COUNT,
  DIRECTOR_VIDEO_COUNT,
  MAX_DIRECTOR_FRAMES,
} from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

/** Lock state and status pill text for one pipeline step-group header. */
export interface StepGroupStatus {
  isBusy: boolean
  /** True when this step is visually de-emphasized (e.g. "Skip casting" mode). */
  isDimmed: boolean
  isUnlocked: boolean
  statusPill: string | null
}

/** Status pill text of the World step: the stage in flight, or what the run holds. */
function resolveWorldStatusPill(counts: PipelineCounts): string | null {
  const world = counts.worldState
  if (!world) return null
  if (counts.worldIsStale) return "Still changed"
  switch (world.status) {
    case "captioning":
      return "Captioning"
    case "posing":
      return "Posing"
    case "viewing":
      return "Views"
    case "meshing":
      return "Meshing"
    case "review":
      return `${counts.worldKeptViews} views`
    case "building":
      return world.buildRefined ? "Refining" : "Building"
    case "done":
      return world.buildRefined ? "Refined" : "Draft"
    case "error":
      return "Failed"
    case "idle":
      return null
  }
}

/** Resolves a step-group header's lock state and status pill from the shared pipeline counts. */
export function resolveStepGroupStatus(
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
          ? "Skipped"
          : counts.castingRun?.status === "directing"
            ? "Directing"
            : counts.castingRun?.status === "generating"
              ? `${counts.readyVariantsCount}/10`
              : counts.mainSelectedCount > 0
                ? `${counts.mainSelectedCount} selected`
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
            ? `${counts.readySheetsCount} ready`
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
            ? `${counts.propCounts.included}/${counts.propCounts.total} included`
            : null,
      }
    case "previz":
      return {
        isBusy: counts.previzIsBusy,
        isDimmed: false,
        isUnlocked: Boolean(
          (counts.selectedCount > 0 && counts.sceneStillImage) ||
          counts.previzState
        ),
        statusPill: !counts.previzHighFidelity
          ? counts.previzState?.status === "done"
            ? "Basic shapes"
            : null
          : counts.previzIsBusy
            ? `${counts.previzMeshes.ready}/${counts.previzMeshes.total} meshes`
            : counts.previzState?.status === "done"
              ? `${counts.previzMeshes.ready} meshes`
              : null,
      }
    case "world":
      return {
        isBusy: counts.worldIsBusy,
        isDimmed: false,
        isUnlocked: Boolean(counts.sceneStillImage || counts.worldState),
        statusPill: resolveWorldStatusPill(counts),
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
            ? "Staging"
            : counts.burstRun?.status === "generating"
              ? `${counts.readyBurstsCount}/${BURST_VIDEO_COUNT}`
              : null,
      }
    case "selects":
      return {
        isBusy: counts.selectsIsBusy,
        isDimmed: false,
        isUnlocked: counts.readyBurstsCount > 0 || counts.selectSets.length > 0,
        statusPill: counts.selectsIsBusy
          ? `Analysing ${counts.analysingSelectsCount}`
          : counts.selectedFramesCount > 0
            ? `${counts.selectedFramesCount} selects`
            : null,
      }
    case "shotList":
      if (counts.isStoryboardDisabled) {
        return {
          isBusy: false,
          isDimmed: true,
          isUnlocked: true,
          statusPill: "Skipped",
        }
      }
      return {
        isBusy: counts.shotListIsBusy,
        isDimmed: false,
        isUnlocked: counts.selectedFramesCount > 0 || counts.shotCount > 0,
        statusPill: counts.shotListIsBusy
          ? "Drafting"
          : counts.shotCount > 0
            ? `${counts.shotCount} shot${counts.shotCount === 1 ? "" : "s"}`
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
            ? "Directing"
            : counts.directorRun?.status === "generating"
              ? `${counts.readyDirectorVideosCount}/${DIRECTOR_VIDEO_COUNT}`
              : counts.directorFramesCount > 0
                ? `${counts.directorFramesCount}/${MAX_DIRECTOR_FRAMES} stills`
                : null,
      }
  }
}

/**
 * Container node framing one of the 10 pipeline steps on the React Flow canvas.
 * A medium-weight ink title, prefixed by its muted step number and an em dash,
 * with a status beside it, sits on a tonal surface (never a border).
 * A busy step illuminates its status pill with a specular border beam and
 * shimmering text; locked steps dim their title instead of fading the group.
 */
export const StepGroupNode = memo(function StepGroupNode({ data }: NodeProps) {
  const { code, stepId, title } = data as StepGroupNodeData
  const { confirmCastAndProceedToScene, pauseAllBursts, playAllBursts } =
    useCanvasActions()

  const counts = usePipelineCounts()
  const { isBusy, isDimmed, isUnlocked, statusPill } = resolveStepGroupStatus(
    stepId,
    counts
  )

  const isActiveSurface = isUnlocked && !isDimmed

  const canStageSceneFromCasting =
    stepId === "casting" && counts.mainSelectedCount > 0 && !counts.isDirectCast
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
          style={{ top: GROUP_HEADER_OFFSET_Y / 2 }}
          type="target"
        />
      )}
      {stepId !== "director" && (
        <Handle
          isConnectable={false}
          position={Position.Right}
          style={{ top: GROUP_HEADER_OFFSET_Y / 2 }}
          type="source"
        />
      )}

      <div className="flex h-9 items-center justify-between gap-3 px-2.5">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h2
            className={cn(
              "truncate text-xs font-medium",
              isActiveSurface ? "text-foreground" : "text-muted-foreground"
            )}
          >
            <span className="text-muted-foreground">{code}—</span>
            {title}
          </h2>

          {statusPill && (
            <Badge
              className={cn(
                "gap-1.5",
                isBusy
                  ? "generating-border text-foreground [--border-beam-width:1px]"
                  : "font-normal"
              )}
              variant={isBusy ? "quiet" : "plain"}
            >
              {isBusy && <Spinner size="xs" />}
              <span className={cn(isBusy && "text-shimmer")}>{statusPill}</span>
            </Badge>
          )}
        </div>

        </div>

      {hasStepFooter(stepId) && (
        <StepActionBar
          className="absolute inset-x-2.5 bottom-2.5"
          style={{ height: STEP_FOOTER_ACTION_HEIGHT }}
        >
          {stepId === "bursts" ? (
            <>
              <StepAction
                disabled={counts.readyBurstsCount === 0}
                icon={<PlayIcon aria-hidden="true" weight="fill" />}
                onClick={playAllBursts}
                variant="secondary"
              >
                Play all
              </StepAction>
              <StepAction
                disabled={counts.readyBurstsCount === 0}
                icon={<PauseIcon aria-hidden="true" weight="fill" />}
                onClick={pauseAllBursts}
                variant="secondary"
              >
                Pause all
              </StepAction>
            </>
          ) : (
            <StepAction
              disabled={!(canStageSceneFromCasting || canStageSceneFromSheets)}
              icon={<ProceedIcon aria-hidden="true" />}
              onClick={confirmCastAndProceedToScene}
            >
              Stage scene
            </StepAction>
          )}
        </StepActionBar>
      )}
    </div>
  )
})
