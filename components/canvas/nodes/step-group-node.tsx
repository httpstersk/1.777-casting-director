"use client"

import { Handle, type NodeProps, Position } from "@xyflow/react"
import { useAtom } from "jotai"
import { memo, useState } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { StepCanvasHint } from "@/components/canvas/step-hint/step-canvas-hint"
import { StepHintPopover } from "@/components/canvas/step-hint/step-hint-popover"
import { usePipelineCounts } from "@/components/canvas/use-pipeline-counts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  StepAction,
  StepActionBar,
} from "@/components/canvas/step-action/step-action"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { sheetInheritSceneLightingAtom } from "@/lib/atoms"
import type { StepGroupNodeData } from "@/lib/canvas/build-graph"
import {
  GROUP_HEADER_OFFSET_Y,
  hasStepFooter,
  STEP_FOOTER_ACTION_HEIGHT,
} from "@/lib/canvas/layout"
import { PauseIcon, PlayIcon, ProceedIcon, SkipIcon } from "@/lib/icons"
import {
  canSkipToSheets,
  resolveStepGroupStatus,
} from "@/lib/canvas/step-status"
import { cn } from "@/lib/utils"

/**
 * Container node framing one of the 10 pipeline steps on the React Flow canvas.
 * A medium-weight ink title, prefixed by its muted step number and an em dash,
 * with a status beside it, sits on a tonal surface (never a border).
 * A busy step illuminates its status pill with a specular border beam and
 * shimmering text; locked steps dim their title instead of fading the group.
 */
export const StepGroupNode = memo(function StepGroupNode({ data }: NodeProps) {
  const { code, stepId, title } = data as StepGroupNodeData
  const {
    confirmCastAndProceedToScene,
    focusStep,
    pauseAllBursts,
    playAllBursts,
  } = useCanvasActions()

  const counts = usePipelineCounts()
  const [sheetInheritSceneLighting, setSheetInheritSceneLighting] = useAtom(
    sheetInheritSceneLightingAtom
  )
  const [isHintOpen, setIsHintOpen] = useState(false)
  const { isBusy, isDimmed, isUnlocked, statusPill } = resolveStepGroupStatus(
    stepId,
    counts
  )

  const isActiveSurface = isUnlocked && !isDimmed
  const showSkipToSheets = stepId === "reference" && canSkipToSheets(counts)
  const showSceneLightingSwitch = stepId === "sheets"
  const hasSceneStill = Boolean(counts.sceneStillImage)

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
      <StepCanvasHint
        counts={counts}
        onOpenPopover={() => setIsHintOpen(true)}
        stepId={stepId}
      />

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

      <div
        className="flex h-9 items-center justify-between gap-3 px-2.5"
        onDoubleClick={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("button, label, input, [role='switch']")
          ) {
            return
          }
          focusStep(stepId)
        }}
      >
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

        <div className="flex shrink-0 items-center gap-1.5">
          {showSkipToSheets && (
            <Button
              className="nodrag nopan"
              onClick={() => focusStep("sheets")}
              size="xs"
              title="Skip Reference and Casting and upload your own character sheet in Step 03"
              variant="ghost"
            >
              <SkipIcon aria-hidden="true" />
              <span>Skip to Sheets</span>
            </Button>
          )}

          {showSceneLightingSwitch && (
            <label
              className={cn(
                "nodrag nopan flex shrink-0 items-center gap-1.5 text-xs",
                hasSceneStill
                  ? "cursor-pointer text-muted-foreground"
                  : "cursor-not-allowed text-muted-foreground/50"
              )}
              title={
                hasSceneStill
                  ? "Inherit lighting, color temperature, and contrast from the uploaded scene image instead of Cinematic Studio lighting. Applies the next time a sheet is generated."
                  : "Upload a scene image in Step 04 · Scene to inherit its lighting."
              }
            >
              <span>Scene lighting</span>
              <Switch
                aria-label="Inherit lighting from uploaded scene image"
                checked={hasSceneStill && sheetInheritSceneLighting}
                disabled={!hasSceneStill}
                onCheckedChange={setSheetInheritSceneLighting}
              />
            </label>
          )}

          <StepHintPopover
            counts={counts}
            onOpenChange={setIsHintOpen}
            open={isHintOpen}
            stepId={stepId}
          />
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
