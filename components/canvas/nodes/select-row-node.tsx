"use client"

import type { NodeProps } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { FrameTile } from "@/components/canvas/nodes/frame-tile"
import { StepAction } from "@/components/canvas/step-action/step-action"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { getBurstItemAtom, getBurstSelectsAtom } from "@/lib/atoms"
import type { SelectRowNodeData } from "@/lib/canvas/build-graph"
import {
  FRAME_TILE_WIDTH,
  SELECT_ROW_LABEL_WIDTH,
  SELECT_ROW_VISIBLE_FRAMES,
} from "@/lib/canvas/layout"
import { ErrorIcon, ProceedIcon, RegenerateIcon } from "@/lib/icons"
import { cn, getCodeShimmerDelayMs } from "@/lib/utils"

/** Visual state of a select row's frame area while it has zero selected frames. */
type SelectRowFrameAreaStatus =
  "analysing" | "needs-attention" | "ready-to-pick" | "waiting"

/** Resolves a select row's empty-frame-area state. Priority mirrors the original chain: analysing beats needing attention beats ready-to-pick beats waiting. */
function resolveSelectRowFrameAreaStatus(options: {
  isAnalysing: boolean
  isBurstReady: boolean
  isEmptyResult: boolean
  isError: boolean
}): SelectRowFrameAreaStatus {
  if (options.isAnalysing) return "analysing"
  if (options.isError || options.isEmptyResult) return "needs-attention"
  if (options.isBurstReady) return "ready-to-pick"
  return "waiting"
}

/** Props for {@link SelectRowFrameArea}. */
interface SelectRowFrameAreaProps {
  /** Whether the retry affordance should render (burst clip ready, not mid-analysis). */
  canRepick: boolean
  /** Message shown in the `"needs-attention"` state. */
  message: string
  /** Callback to re-run the Frame Selects Editor for this burst. */
  onRetry: () => void
  /** Resolved visual state. */
  status: SelectRowFrameAreaStatus
}

/**
 * Centered status content for a select row's frame area while `frameCount === 0`:
 * an analysing spinner message, an error/empty-result notice with retry, a
 * "Pick frames" call to action, or a "waiting for clip" notice.
 */
function SelectRowFrameArea({
  canRepick,
  message,
  onRetry,
  status,
}: SelectRowFrameAreaProps) {
  switch (status) {
    case "analysing":
      return (
        <p className="text-shimmer relative z-10 text-xs text-foreground">
          Detecting cuts…
        </p>
      )
    case "needs-attention":
      return (
        <div className="flex items-center gap-3 px-4">
          <ErrorIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-destructive"
          />
          <p className="line-clamp-2 max-w-md text-left text-xs text-muted-foreground">
            {message}
          </p>
          {canRepick && (
            <StepAction
              className="nodrag nopan"
              icon={<RegenerateIcon aria-hidden="true" />}
              onClick={onRetry}
              size="compact"
            >
              Retry
            </StepAction>
          )}
        </div>
      )
    case "ready-to-pick":
      return (
        <StepAction
          className="nodrag nopan"
          icon={<ProceedIcon aria-hidden="true" />}
          onClick={onRetry}
          size="compact"
        >
          Pick frames
        </StepAction>
      )
    case "waiting":
      return <p className="text-xs text-muted-foreground">Waiting for clip</p>
  }
}

/**
 * Step 09 · Row strip for one burst inside `group-selects`. Shows the burst
 * label and, until frames arrive, the Frame Selects Editor status in the
 * frame area. Once frames arrive they sit in a CSS scroll-snap strip that
 * scrolls sideways when the burst has more stills than fit.
 */
export const SelectRowNode = memo(function SelectRowNode({ data }: NodeProps) {
  const { burstId, defaultGrammar, defaultTitle } = data as SelectRowNodeData

  const { retryBurstFrames } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()
  const burst = useAtomValue(getBurstItemAtom(burstId))
  const selects = useAtomValue(getBurstSelectsAtom(burstId))
  const frames = selects?.frames ?? []
  const frameCount = frames.length

  const isBurstReady = Boolean(burst?.status === "ready" && burst.videoUrl)
  const isAnalysing = selects?.status === "generating"
  const isError = selects?.status === "error"
  const isEmptyResult = selects?.status === "ready" && frameCount === 0
  const canRepick = isBurstReady && !isAnalysing

  return (
    <div
      className={cn(
        "flex h-full w-full rounded-tile bg-secondary",
        isAnalysing && "generating-border"
      )}
      style={
        isAnalysing
          ? { "--shimmer-delay": `${getCodeShimmerDelayMs(burstId)}ms` }
          : undefined
      }
    >
      <div
        className="flex shrink-0 flex-col justify-between p-2.5"
        style={{ width: SELECT_ROW_LABEL_WIDTH }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <TileNode.Badge variant="solid">{burstId}</TileNode.Badge>
            {isAnalysing && (
              <Spinner label={`Analysing Burst ${burstId}`} size="sm" />
            )}
          </div>
          <p className="mt-3 truncate text-xs font-medium text-foreground">
            {burst?.title ?? defaultTitle}
          </p>
          {isDetailVisible && (
            <p className="truncate text-xs text-muted-foreground">
              {burst?.grammar ?? defaultGrammar}
            </p>
          )}
        </div>

        {isDetailVisible && (
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs text-muted-foreground tabular-nums">
              {frameCount > 0 ? `${frameCount} selected` : "—"}
            </span>
            {canRepick && selects && (
              <Button
                aria-label={`Re-pick frames for Burst ${burstId}`}
                className="nodrag nopan"
                onClick={() => void retryBurstFrames(burstId)}
                size="icon-sm"
                title="Re-pick frames"
                variant="raised"
              >
                <RegenerateIcon aria-hidden="true" />
              </Button>
            )}
          </div>
        )}
      </div>

      {frameCount > 0 && (
        <div
          aria-label={`Burst ${burstId} selects`}
          className={cn(
            "flex min-w-0 flex-1 snap-x snap-mandatory [scrollbar-width:thin] gap-2.5 overflow-x-auto overscroll-x-contain py-2.5 pr-2.5",
            // Only claim wheel/trackpad scrolling when there is something to scroll, so rows that fit still pan the canvas.
            frameCount > SELECT_ROW_VISIBLE_FRAMES && "nowheel"
          )}
          role="region"
        >
          {frames.map((frame, frameIndex) => (
            <div
              className="shrink-0 snap-start"
              key={frame.imageUrl}
              style={{ width: FRAME_TILE_WIDTH }}
            >
              <FrameTile
                burstId={burstId}
                frame={frame}
                frameIndex={frameIndex}
              />
            </div>
          ))}
        </div>
      )}

      {frameCount === 0 && (
        <div
          className={cn(
            "relative my-2.5 mr-2.5 flex flex-1 items-center justify-center overflow-hidden rounded-tile bg-card text-center",
            isAnalysing && "dot-matrix-grid"
          )}
        >
          {isAnalysing && (
            <div aria-hidden="true" className="canvas-shimmer-sweep" />
          )}
          <SelectRowFrameArea
            canRepick={canRepick}
            message={
              isError
                ? (selects?.error ?? "Frame selection failed.")
                : "No usable frames found in this clip."
            }
            onRetry={() => void retryBurstFrames(burstId)}
            status={resolveSelectRowFrameAreaStatus({
              isAnalysing,
              isBurstReady,
              isEmptyResult,
              isError,
            })}
          />
        </div>
      )}
    </div>
  )
})
