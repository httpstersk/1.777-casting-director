"use client"

import { Handle, type NodeProps, Position } from "@xyflow/react"
import { type PrimitiveAtom, useAtom, useAtomValue } from "jotai"
import { memo, useState } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import {
  StepAction,
  StepActionBar,
} from "@/components/canvas/step-action/step-action"
import { StepCanvasHint } from "@/components/canvas/step-hint/step-canvas-hint"
import { StepHintPopover } from "@/components/canvas/step-hint/step-hint-popover"
import {
  getIsDockStepActiveAtom,
  getStepGroupViewAtom,
} from "@/components/canvas/use-pipeline-counts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  burstResolutionAtom,
  effectiveVideoModelAtom,
  mediaProviderAtom,
  providerCapabilitiesAtom,
  type CanvasStepId,
  sheetInheritSceneLightingAtom,
  videoSheetResolutionAtom,
} from "@/lib/atoms"
import type { StepGroupNodeData } from "@/lib/canvas/build-graph"
import {
  GROUP_HEADER_OFFSET_Y,
  hasStepFooter,
  STEP_FOOTER_ACTION_HEIGHT,
} from "@/lib/canvas/layout"
import {
  AuditionIcon,
  PauseIcon,
  PlayIcon,
  ProceedIcon,
  SkipIcon,
  VideoSheetIcon,
} from "@/lib/icons"
import {
  type BurstVideoResolution,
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

/** Header segmented control (or fixed-tier badge) for output resolution on the active video model. */
function ResolutionSwitch({
  ariaLabel,
  atom,
  disabled,
  fixedNoun,
  optionSuffix,
}: {
  ariaLabel: string
  atom: PrimitiveAtom<BurstVideoResolution>
  disabled: boolean
  fixedNoun: string
  optionSuffix: string
}) {
  const [resolution, setResolution] = useAtom(atom)
  const videoModel = useAtomValue(effectiveVideoModelAtom)
  const modelOption = resolveVideoModelOption(videoModel)
  const effectiveResolution = resolveBurstVideoResolutionForModel(
    resolution,
    videoModel
  )
  const options = getBurstVideoResolutionOptionsForModel(videoModel).map(
    (option) => ({
      label: option.label,
      title: `${option.title}. ${optionSuffix}`,
      value: option.id,
    })
  )

  if (options.length <= 1) {
    const fixedOption = options[0]
    if (!fixedOption) return null
    return (
      <Badge
        className="nodrag nopan tabular-nums"
        title={`${modelOption.longLabel} renders ${fixedNoun} at ${fixedOption.label} only.`}
        variant="quiet"
      >
        {fixedOption.label}
      </Badge>
    )
  }

  return (
    <SegmentedControl
      aria-label={ariaLabel}
      className="nodrag nopan"
      disabled={disabled}
      itemClassName="tabular-nums"
      onValueChange={setResolution}
      options={options}
      size="xs"
      value={effectiveResolution}
      variant="surface"
    />
  )
}

/** Step-specific inline control rendered to the left of the header hint button. */
function StepHeaderControl({
  canSkipToSheets,
  hasSceneStill,
  isBusy,
  onFocusStep,
  stepId,
}: {
  canSkipToSheets: boolean
  hasSceneStill: boolean
  isBusy: boolean
  onFocusStep: (stepId: CanvasStepId) => void
  stepId: CanvasStepId
}) {
  switch (stepId) {
    case "reference":
      if (!canSkipToSheets) return null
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
      return <SheetSceneLightingSwitch hasSceneStill={hasSceneStill} />
    case "videoSheets":
      return (
        <ResolutionSwitch
          ariaLabel="Video sheet resolution"
          atom={videoSheetResolutionAtom}
          disabled={isBusy}
          fixedNoun="video sheets"
          optionSuffix="Applies to the next character video sheet render."
        />
      )
    case "bursts":
      return (
        <ResolutionSwitch
          ariaLabel="Burst video resolution"
          atom={burstResolutionAtom}
          disabled={isBusy}
          fixedNoun="bursts"
          optionSuffix="Applies to the next shoot or clip regeneration."
        />
      )
    default:
      return null
  }
}

/** Footer actions rendered only inside `videoSheets`, isolating provider subscriptions. */
function VideoSheetsFooterActions({
  canStageSceneFromSheets,
  hasMissingVideoSheet,
  hasMissingVoice,
  onConfirmCast,
  onDesignMissingVoices,
  onGenerateAllVideoSheets,
  videoSheetsIsBusy,
}: {
  canStageSceneFromSheets: boolean
  hasMissingVideoSheet: boolean
  hasMissingVoice: boolean
  onConfirmCast: () => void
  onDesignMissingVoices: () => void
  onGenerateAllVideoSheets: () => void
  videoSheetsIsBusy: boolean
}) {
  const provider = useAtomValue(mediaProviderAtom)
  const capabilities = useAtomValue(providerCapabilitiesAtom)

  return (
    <>
      {hasMissingVoice ? (
        <StepAction
          disabled={videoSheetsIsBusy || !capabilities.voiceDesign}
          icon={<AuditionIcon aria-hidden="true" />}
          onClick={onDesignMissingVoices}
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
          disabled={!hasMissingVideoSheet || videoSheetsIsBusy}
          icon={<VideoSheetIcon aria-hidden="true" />}
          onClick={onGenerateAllVideoSheets}
          variant="secondary"
        >
          Generate all
        </StepAction>
      )}
      <StepAction
        disabled={!canStageSceneFromSheets}
        icon={<ProceedIcon aria-hidden="true" />}
        onClick={onConfirmCast}
      >
        Stage scene
      </StepAction>
    </>
  )
}

/**
 * Container node framing a pipeline step on the React Flow canvas.
 * The number pill tracks the current step in the dock.
 * A busy step illuminates its status pill with a specular border beam and
 * shimmering text; locked steps dim their title instead of fading the group.
 */
export const StepGroupNode = memo(function StepGroupNode({ data }: NodeProps) {
  const { code, stepId, title } = data as StepGroupNodeData
  const {
    confirmCastAndProceedToScene,
    designMissingVoices,
    focusStep,
    generateAllVideoSheets,
    pauseAllBursts,
    playAllBursts,
  } = useCanvasActions()

  const view = useAtomValue(getStepGroupViewAtom(stepId))
  const isCurrent = useAtomValue(getIsDockStepActiveAtom(stepId))
  const [isHintOpen, setIsHintOpen] = useState(false)
  const { isBusy, isDimmed, isUnlocked, statusPill } = view

  const isActiveSurface = isUnlocked && !isDimmed

  return (
    <div
      className={cn(
        "relative h-full w-full",
        isActiveSurface ? "studio-group-surface" : "studio-group-locked"
      )}
    >
      <StepCanvasHint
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
        <div className="flex min-w-0 items-center gap-2">
          <h2
            className={cn(
              "truncate text-xs font-medium",
              isActiveSurface ? "text-foreground" : "text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "mr-2 inline-flex h-5 min-w-7 items-center justify-center rounded-full tabular-nums",
                isCurrent
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground"
              )}
            >
              {code}
            </span>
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
            canSkipToSheets={view.canSkipToSheets}
            hasSceneStill={view.hasSceneStill}
            isBusy={isBusy}
            onFocusStep={focusStep}
            stepId={stepId}
          />

          <StepHintPopover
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
                disabled={!view.hasReadyBursts}
                icon={<PlayIcon aria-hidden="true" weight="fill" />}
                onClick={playAllBursts}
                variant="secondary"
              >
                Play all
              </StepAction>
              <StepAction
                disabled={!view.hasReadyBursts}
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
                disabled={!view.canStageSceneFromSheets}
                icon={<VideoSheetIcon aria-hidden="true" />}
                onClick={() => focusStep("videoSheets")}
                variant="secondary"
              >
                Video sheets
              </StepAction>
              <StepAction
                disabled={!view.canStageSceneFromSheets}
                icon={<ProceedIcon aria-hidden="true" />}
                onClick={confirmCastAndProceedToScene}
              >
                Stage scene
              </StepAction>
            </>
          ) : stepId === "videoSheets" ? (
            <VideoSheetsFooterActions
              canStageSceneFromSheets={view.canStageSceneFromSheets}
              hasMissingVideoSheet={view.hasMissingVideoSheet}
              hasMissingVoice={view.hasMissingVoice}
              onConfirmCast={confirmCastAndProceedToScene}
              onDesignMissingVoices={() => void designMissingVoices()}
              onGenerateAllVideoSheets={() => void generateAllVideoSheets()}
              videoSheetsIsBusy={view.videoSheetsIsBusy}
            />
          ) : (
            <StepAction
              disabled={!view.canStageSceneFromCasting}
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
