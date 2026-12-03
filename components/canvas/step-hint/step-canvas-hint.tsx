"use client"

import { useAtomValue } from "jotai"
import { memo } from "react"

import { useCanvasDetailVisible } from "@/components/canvas/canvas-actions-context"
import { canvasHintsVisibleAtom, type CanvasStepId } from "@/lib/atoms"
import type { PipelineCounts } from "@/lib/canvas/pipeline-counts"
import {
  resolveRecommendedNextStepId,
  resolveStepLiveHint,
  STEP_HINTS,
} from "@/lib/canvas/step-hints"

/** Props for {@link StepCanvasHint}. */
export interface StepCanvasHintProps {
  /** Shared live pipeline counts. */
  counts: PipelineCounts
  /** Opens this step's detailed hint popover when the user clicks the active nudge pill. */
  onOpenPopover: () => void
  /** Pipeline step this floating caption belongs to. */
  stepId: CanvasStepId
}

/**
 * Quiet on-canvas hint rendered directly above a `StepGroupNode` (zero impact
 * on node geometry or child coordinates). Highlights the single recommended next
 * step with a clickable live nudge pill, while giving every other step a subtle
 * frame-drawn caption so the 10-step canvas reads like an annotated storyboard.
 */
export const StepCanvasHint = memo(function StepCanvasHint({
  counts,
  onOpenPopover,
  stepId,
}: StepCanvasHintProps) {
  const isHintsVisible = useAtomValue(canvasHintsVisibleAtom)
  const isDetailVisible = useCanvasDetailVisible()

  if (!isHintsVisible || !isDetailVisible) return null

  const hint = STEP_HINTS[stepId]
  const isRecommendedNext = resolveRecommendedNextStepId(counts) === stepId

  if (isRecommendedNext) {
    const liveHint = resolveStepLiveHint(stepId, counts)
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-full mb-2 flex items-center">
        <button
          aria-label={`Open tips for Step ${hint.code} ${hint.title}`}
          className="nodrag nopan pointer-events-auto focus-ring inline-flex max-w-full items-center gap-2 rounded-full bg-card px-3 py-1 text-left text-xs text-foreground transition-colors hover:bg-secondary"
          onClick={onOpenPopover}
          style={{ backgroundImage: "var(--noise-texture)" }}
          type="button"
        >
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full bg-primary"
          />
          <span className="truncate">{liveHint}</span>
          <span className="shrink-0 font-medium text-muted-foreground">
            Tips
          </span>
        </button>
      </div>
    )
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-full mb-2 flex items-center px-2.5">
      <p className="truncate text-xs text-frame-muted">{hint.canvasCaption}</p>
    </div>
  )
})
