"use client"

import type { NodeProps } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { Button } from "@/components/ui/button"
import { LiveDot } from "@/components/ui/live-dot"
import { getBurstItemAtom, getBurstSelectsAtom } from "@/lib/atoms"
import type { SelectRowNodeData } from "@/lib/canvas/build-graph"
import { SELECT_ROW_LABEL_WIDTH } from "@/lib/canvas/layout"
import { ErrorIcon, RegenerateIcon } from "@/lib/icons"
import { FRAME_CANDIDATE_COUNT } from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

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
        <p className="type-label text-muted-foreground">
          Analysing {FRAME_CANDIDATE_COUNT} frames…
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
            <Button
              className="nodrag nopan"
              onClick={onRetry}
              size="sm"
            >
              <RegenerateIcon aria-hidden="true" />
              <span>Retry</span>
            </Button>
          )}
        </div>
      )
    case "ready-to-pick":
      return (
        <Button className="nodrag nopan" onClick={onRetry} size="sm">
          Pick frames
        </Button>
      )
    case "waiting":
      return (
        <p className="type-label text-muted-foreground">Waiting for clip</p>
      )
  }
}

/**
 * Step 07 · Row strip for one burst inside `group-selects`. Shows the burst
 * label and, until frames arrive, the Frame Selects Editor status in the
 * frame area. Frame tiles are sibling nodes laid over the row.
 */
export const SelectRowNode = memo(function SelectRowNode({ data }: NodeProps) {
  const { burstId, defaultGrammar, defaultTitle, frameCount } =
    data as SelectRowNodeData

  const { retryBurstFrames } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()
  const burst = useAtomValue(getBurstItemAtom(burstId))
  const selects = useAtomValue(getBurstSelectsAtom(burstId))

  const isBurstReady = Boolean(burst?.status === "ready" && burst.videoUrl)
  const isAnalysing = selects?.status === "generating"
  const isError = selects?.status === "error"
  const isEmptyResult = selects?.status === "ready" && frameCount === 0
  const canRepick = isBurstReady && !isAnalysing

  return (
    <div className="flex h-full w-full rounded-tile bg-secondary">
      <div
        className="flex shrink-0 flex-col justify-between p-3"
        style={{ width: SELECT_ROW_LABEL_WIDTH }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <TileNode.Badge variant="solid">{burstId}</TileNode.Badge>
            {isAnalysing && <LiveDot size="sm" />}
          </div>
          <p className="mt-2 truncate text-xs font-semibold tracking-tight text-foreground">
            {burst?.title ?? defaultTitle}
          </p>
          {isDetailVisible && (
            <p className="truncate text-2xs text-muted-foreground">
              {burst?.grammar ?? defaultGrammar}
            </p>
          )}
        </div>

        {isDetailVisible && (
          <div className="flex items-center justify-between gap-1">
            <span className="type-label text-muted-foreground">
              {frameCount > 0 ? `${frameCount} sel` : "—"}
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

      {frameCount === 0 && (
        <div
          className={cn(
            "my-2 mr-2 flex flex-1 items-center justify-center rounded-tile bg-card text-center",
            isAnalysing && "dot-matrix-grid"
          )}
        >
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
