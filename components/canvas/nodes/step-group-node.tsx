"use client"

import { Handle, type NodeProps, Position } from "@xyflow/react"
import { useAtom, useAtomValue } from "jotai"
import { memo, useState } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import {
  StepAction,
  StepActionBar,
} from "@/components/canvas/step-action/step-action"
import { StepCanvasHint } from "@/components/canvas/step-hint/step-canvas-hint"
import { StepHintPopover } from "@/components/canvas/step-hint/step-hint-popover"
import { usePipelineCounts } from "@/components/canvas/use-pipeline-counts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  burstResolutionAtom,
  mediaProviderAtom,
  providerCapabilitiesAtom,
  type CanvasStepId,
  sheetInheritSceneLightingAtom,
  videoModelAtom,
  videoSheetResolutionAtom,
} from "@/lib/atoms"
import type { StepGroupNodeData } from "@/lib/canvas/build-graph"
import {
  GROUP_HEADER_OFFSET_Y,
  hasStepFooter,
  STEP_FOOTER_ACTION_HEIGHT,
} from "@/lib/canvas/layout"
import type { PipelineCounts } from "@/lib/canvas/pipeline-counts"
import {
  canSkipToSheets,
  resolveStepGroupStatus,
} from "@/lib/canvas/step-status"
import {
  AuditionIcon,
  PauseIcon,
  PlayIcon,
  ProceedIcon,
  SkipIcon,
  VideoSheetIcon,
} from "@/lib/icons"
import {
  getBurstVideoResolutionOptionsForModel,
  resolveBurstVideoResolutionForModel,
  resolveVideoModelOption,
} from "@/lib/pipeline/constants"
import { unavailableReason } from "@/lib/pipeline/providers/availability"
import { cn } from "@/lib/utils"

const HEADER_INTERACTIVE_SELECTOR =
  "button, label, input, [role='switch'], [role='radio'], [role='radiogroup']"

/** Step 04 header toggle for inheriting lighting from the uploaded scene still. */
function SheetSceneLightingSwitch({
  hasSceneStill,
}: {
  hasSceneStill: boolean
}) {
  const [sheetInheritSceneLighting, setSheetInheritSceneLighting] = useAtom(
    sheetInheritSceneLightingAtom
  )

  return (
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
          : "Upload a scene image in Step 06 · Scene to inherit its lighting."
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
  )
}

/** Step 04 header segmented control (or fixed-tier badge) for video-sheet output resolution on the active video model. */
function VideoSheetResolutionSwitch({ disabled }: { disabled: boolean }) {
  const [videoSheetResolution, setVideoSheetResolution] = useAtom(
    videoSheetResolutionAtom
  )
  const videoModel = useAtomValue(videoModelAtom)
  const modelOption = resolveVideoModelOption(videoModel)
  const effectiveResolution = resolveBurstVideoResolutionForModel(
    videoSheetResolution,
    videoModel
  )
  const options = getBurstVideoResolutionOptionsForModel(videoModel).map(
    (option) => ({
      label: option.label,
      title: `${option.title}. Applies to the next character video sheet render.`,
      value: option.id,
    })
  )

  if (options.length <= 1) {
    const fixedOption = options[0]
    if (!fixedOption) return null
    return (
      <Badge
        className="nodrag nopan tabular-nums"
        title={`${modelOption.longLabel} renders video sheets at ${fixedOption.label} only.`}
        variant="quiet"
      >
        {fixedOption.label}
      </Badge>
    )
  }

  return (
    <SegmentedControl
      aria-label="Video sheet resolution"
      className="nodrag nopan"
      disabled={disabled}
      itemClassName="tabular-nums"
      onValueChange={setVideoSheetResolution}
      options={options}
      size="xs"
      value={effectiveResolution}
      variant="surface"
    />
  )
}

/** Step 08 header segmented control (or fixed-tier badge) for burst output resolution on the active video model. */
function BurstResolutionSwitch({ disabled }: { disabled: boolean }) {
  const [burstResolution, setBurstResolution] = useAtom(burstResolutionAtom)
  const videoModel = useAtomValue(videoModelAtom)
  const modelOption = resolveVideoModelOption(videoModel)
  const effectiveResolution = resolveBurstVideoResolutionForModel(
    burstResolution,
    videoModel
  )
  const options = getBurstVideoResolutionOptionsForModel(videoModel).map(
    (option) => ({
      label: option.label,
      title: `${option.title}. Applies to the next shoot or clip regeneration.`,
      value: option.id,
    })
  )

  if (options.length <= 1) {
    const fixedOption = options[0]
    if (!fixedOption) return null
    return (
      <Badge
        className="nodrag nopan tabular-nums"
        title={`${modelOption.longLabel} renders bursts at ${fixedOption.label} only.`}
        variant="quiet"
      >
        {fixedOption.label}
      </Badge>
    )
  }

  return (
    <SegmentedControl
      aria-label="Burst video resolution"
      className="nodrag nopan"
      disabled={disabled}
      itemClassName="tabular-nums"
      onValueChange={setBurstResolution}
      options={options}
      size="xs"
      value={effectiveResolution}
      variant="surface"
    />
  )
}

/** Step-specific inline control rendered to the left of the header hint button. */
function StepHeaderControl({
  counts,
  isBusy,
  onFocusStep,
  stepId,
}: {
  counts: PipelineCounts
  isBusy: boolean
  onFocusStep: (stepId: CanvasStepId) => void
  stepId: CanvasStepId
}) {
  switch (stepId) {
    case "reference":
      if (!canSkipToSheets(counts)) return null
      return (
        <Button
          className="nodrag nopan"
          onClick={() => onFocusStep("sheets")}
          size="xs"
          title="Skip Reference and Casting and upload your own character sheet in Step 04"
          variant="ghost"
        >
          <SkipIcon aria-hidden="true" />
          <span>Skip to Sheets</span>
        </Button>
      )
    case "sheets":
      return (
        <SheetSceneLightingSwitch
          hasSceneStill={Boolean(counts.sceneStillImage)}
        />
      )
    case "videoSheets":
      return <VideoSheetResolutionSwitch disabled={isBusy} />
    case "bursts":
      return <BurstResolutionSwitch disabled={isBusy} />
    default:
      return null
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
  const provider = useAtomValue(mediaProviderAtom)
  const capabilities = useAtomValue(providerCapabilitiesAtom)
  const {
    confirmCastAndProceedToScene,
    designMissingVoices,
    focusStep,
    generateAllVideoSheets,
    pauseAllBursts,
    playAllBursts,
  } = useCanvasActions()

  const counts = usePipelineCounts()
  const [isHintOpen, setIsHintOpen] = useState(false)
  const { isBusy, isDimmed, isUnlocked, statusPill } = resolveStepGroupStatus(
    stepId,
    counts
  )

  const isActiveSurface = isUnlocked && !isDimmed

  const canStageSceneFromCasting =
    stepId === "casting" && counts.mainSelectedCount > 0 && !counts.isDirectCast
  const canStageSceneFromSheets =
    (stepId === "sheets" || stepId === "videoSheets") &&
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
            event.target.closest(HEADER_INTERACTIVE_SELECTOR)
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
          <StepHeaderControl
            counts={counts}
            isBusy={isBusy}
            onFocusStep={focusStep}
            stepId={stepId}
          />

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
          ) : stepId === "sheets" ? (
            <>
              <StepAction
                disabled={!canStageSceneFromSheets}
                icon={<VideoSheetIcon aria-hidden="true" />}
                onClick={() => focusStep("videoSheets")}
                variant="secondary"
              >
                Video sheets
              </StepAction>
              <StepAction
                disabled={!canStageSceneFromSheets}
                icon={<ProceedIcon aria-hidden="true" />}
                onClick={confirmCastAndProceedToScene}
              >
                Stage scene
              </StepAction>
            </>
          ) : stepId === "videoSheets" ? (
            <>
              {counts.missingVoiceCount > 0 ? (
                <StepAction
                  disabled={counts.videoSheetsIsBusy || !capabilities.voiceDesign}
                  icon={<AuditionIcon aria-hidden="true" />}
                  onClick={() => void designMissingVoices()}
                  title={
                    capabilities.voiceDesign
                      ? undefined
                      : `Voice design: ${unavailableReason(provider)}. Upload a voice per character instead.`
                  }
                  variant="secondary"
                >
                  Design voices
                </StepAction>
              ) : (
                <StepAction
                  disabled={
                    counts.videoSheetMissingCount === 0 ||
                    counts.videoSheetsIsBusy
                  }
                  icon={<VideoSheetIcon aria-hidden="true" />}
                  onClick={() => void generateAllVideoSheets()}
                  variant="secondary"
                >
                  Generate all
                </StepAction>
              )}
              <StepAction
                disabled={!canStageSceneFromSheets}
                icon={<ProceedIcon aria-hidden="true" />}
                onClick={confirmCastAndProceedToScene}
              >
                Stage scene
              </StepAction>
            </>
          ) : (
            <StepAction
              disabled={!canStageSceneFromCasting}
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
