"use client"

import { useAtomValue, useSetAtom } from "jotai"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { MediaProviderLogo } from "@/components/canvas/top-bar/provider-logos"
import { pipelineCountsAtom } from "@/components/canvas/use-pipeline-counts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  type CanvasStepId,
  effectiveImageModelAtom,
  effectiveVideoModelAtom,
  mediaProviderAtom,
  openStudioGuideAtom,
} from "@/lib/atoms"
import {
  getAdjacentStepIds,
  resolveStepLiveHint,
  STEP_HINTS,
} from "@/lib/canvas/step-hints"
import {
  CloseIcon,
  GuideIcon,
  HintIcon,
  NextStepIcon,
  PreviousStepIcon,
  ProceedIcon,
} from "@/lib/icons"
import { MEDIA_PROVIDERS } from "@/lib/pipeline/providers/provider-ids"
import { resolveStepProviderModel } from "@/lib/provider-links"

/** Props for {@link StepHintPopover}. */
export interface StepHintPopoverProps {
  /** Controlled open state so the floating canvas hint pill can also open this popover. */
  onOpenChange: (open: boolean) => void
  /** Whether the hint popover is currently open. */
  open: boolean
  /** Pipeline step represented by this popover. */
  stepId: CanvasStepId
}

/** Mounted only when the popover is open so closed popovers hold zero live subscriptions. */
function StepHintPopoverBody({
  onOpenChange,
  stepId,
}: {
  onOpenChange: (open: boolean) => void
  stepId: CanvasStepId
}) {
  const { focusStep } = useCanvasActions()
  const counts = useAtomValue(pipelineCountsAtom)
  const imageModel = useAtomValue(effectiveImageModelAtom)
  const videoModel = useAtomValue(effectiveVideoModelAtom)
  const provider = useAtomValue(mediaProviderAtom)
  const providerLabel = MEDIA_PROVIDERS[provider].label
  const openStudioGuide = useSetAtom(openStudioGuideAtom)

  const hint = STEP_HINTS[stepId]
  const liveHint = resolveStepLiveHint(stepId, counts)
  const falModel = resolveStepProviderModel(
    provider,
    stepId,
    imageModel,
    videoModel
  )
  const { next, previous } = getAdjacentStepIds(stepId)

  function jumpToStep(target: CanvasStepId) {
    onOpenChange(false)
    focusStep(target)
  }

  function handleOpenFullGuide() {
    onOpenChange(false)
    openStudioGuide("manual")
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <PopoverTitle className="truncate">
            <span className="text-muted-foreground">{hint.code}—</span>
            {hint.title}
          </PopoverTitle>
          <Badge variant="quiet">{hint.requirement}</Badge>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <kbd
            className="inline-flex h-5 min-w-5 items-center justify-center rounded-inset bg-secondary px-1.5 font-mono text-xs text-muted-foreground"
            title={`Press ${hint.shortcut} to focus this step`}
          >
            {hint.shortcut}
          </kbd>
          <PopoverClose
            render={
              <Button
                aria-label={`Close Step ${hint.code} tips`}
                size="icon-xs"
                variant="secondary"
              />
            }
          >
            <CloseIcon aria-hidden="true" />
          </PopoverClose>
        </div>
      </div>

      <div className="space-y-1 rounded-field bg-secondary px-2.5 py-2">
        <p className="text-xs font-medium text-foreground">Right now</p>
        <p className="text-xs leading-5 text-muted-foreground">{liveHint}</p>
      </div>

      <PopoverDescription>{hint.summary}</PopoverDescription>

      <ul className="space-y-1.5" role="list">
        {hint.tips.map((tip) => (
          <li
            className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"
            key={tip}
          >
            <span
              aria-hidden="true"
              className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground/60"
            />
            <span>{tip}</span>
          </li>
        ))}
      </ul>

      {falModel && (
        <a
          className="focus-ring flex items-center justify-between gap-2 rounded-field bg-secondary/70 px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          href={falModel.url}
          rel="noopener noreferrer"
          target="_blank"
          title={`Open ${falModel.endpointId} on ${providerLabel}`}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <MediaProviderLogo provider={provider} />
            <span className="truncate font-medium text-foreground">
              {falModel.label}
            </span>
            {falModel.note && (
              <span className="truncate text-muted-foreground">
                · {falModel.note}
              </span>
            )}
          </span>
          <ProceedIcon aria-hidden="true" className="size-3 shrink-0" />
        </a>
      )}

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1">
          {previous && (
            <Button
              onClick={() => jumpToStep(previous)}
              size="xs"
              variant="secondary"
            >
              <PreviousStepIcon aria-hidden="true" />
              <span>{STEP_HINTS[previous].code}</span>
            </Button>
          )}
          {next && (
            <Button
              onClick={() => jumpToStep(next)}
              size="xs"
              variant="secondary"
            >
              <span>
                {STEP_HINTS[next].code}—{STEP_HINTS[next].title}
              </span>
              <NextStepIcon aria-hidden="true" />
            </Button>
          )}
        </div>

        <Button onClick={handleOpenFullGuide} size="xs" variant="ghost">
          <GuideIcon aria-hidden="true" />
          <span>Guide</span>
        </Button>
      </div>
    </>
  )
}

/**
 * Per-step contextual guide popover anchored to a quiet info button in each
 * `StepGroupNode` header. Portals above the React Flow canvas so it stays
 * crisp and unclipped at any zoom level.
 */
export const StepHintPopover = memo(function StepHintPopover({
  onOpenChange,
  open,
  stepId,
}: StepHintPopoverProps) {
  const hint = STEP_HINTS[stepId]

  return (
    <Popover onOpenChange={onOpenChange} open={open}>
      <PopoverTrigger
        aria-label={`Tips for Step ${hint.code} ${hint.title}`}
        className="nodrag nopan"
        render={
          <Button
            size="icon-xs"
            title={`Step ${hint.code} tips (Key: ${hint.shortcut})`}
            variant="ghost"
          />
        }
      >
        <HintIcon aria-hidden="true" />
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="nodrag nopan nowheel space-y-3"
        side="right"
        sideOffset={12}
      >
        {open && (
          <StepHintPopoverBody onOpenChange={onOpenChange} stepId={stepId} />
        )}
      </PopoverContent>
    </Popover>
  )
})
