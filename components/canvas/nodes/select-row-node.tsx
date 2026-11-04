"use client"

import { ArrowCounterClockwise, WarningCircle } from "@phosphor-icons/react"
import type { NodeProps } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { getBurstItemAtom, getBurstSelectsAtom } from "@/lib/atoms"
import type { SelectRowNodeData } from "@/lib/canvas/build-graph"
import { FRAME_CANDIDATE_COUNT } from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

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
    <div className="flex h-full w-full rounded-2xl bg-secondary/50">
      <div className="flex w-[128px] shrink-0 flex-col justify-between p-3">
        <div className="min-w-0">
          <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-foreground px-2.5 font-dot text-[11px] tracking-wider text-background uppercase">
            <span>{burstId}</span>
            {isAnalysing && (
              <span
                aria-hidden="true"
                className="size-1.5 animate-pulse rounded-full bg-signal"
              />
            )}
          </span>
          <p className="mt-2 truncate text-xs font-bold tracking-[-0.02em] text-foreground">
            {burst?.title ?? defaultTitle}
          </p>
          {isDetailVisible && (
            <p className="truncate text-[11px] text-muted-foreground">
              {burst?.grammar ?? defaultGrammar}
            </p>
          )}
        </div>

        {isDetailVisible && (
          <div className="flex items-center justify-between gap-1">
            <span className="font-dot text-[11px] tracking-wider text-muted-foreground uppercase tabular-nums">
              {frameCount > 0 ? `${frameCount} sel` : "—"}
            </span>
            {canRepick && selects && (
              <button
                aria-label={`Re-pick frames for Burst ${burstId}`}
                className="nodrag nopan studio-flat-bar inline-flex size-7 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.95]"
                onClick={() => void retryBurstFrames(burstId)}
                title="Re-pick frames"
                type="button"
              >
                <ArrowCounterClockwise
                  aria-hidden="true"
                  className="size-3.5"
                />
              </button>
            )}
          </div>
        )}
      </div>

      {frameCount === 0 && (
        <div
          className={cn(
            "my-2 mr-2 flex flex-1 items-center justify-center rounded-xl text-center",
            isAnalysing ? "dot-matrix-grid bg-secondary" : "bg-secondary/60"
          )}
        >
          {isAnalysing ? (
            <p className="font-dot text-xs tracking-[0.1em] text-muted-foreground uppercase">
              Analysing {FRAME_CANDIDATE_COUNT} frames…
            </p>
          ) : isError || isEmptyResult ? (
            <div className="flex items-center gap-3 px-4">
              <WarningCircle
                aria-hidden="true"
                className="size-4 shrink-0 text-signal"
              />
              <p className="line-clamp-2 max-w-md text-left text-xs text-muted-foreground">
                {isError
                  ? (selects?.error ?? "Frame selection failed.")
                  : "No usable frames found in this clip."}
              </p>
              {canRepick && (
                <button
                  className="nodrag nopan inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-foreground px-3 text-[11px] font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.97]"
                  onClick={() => void retryBurstFrames(burstId)}
                  type="button"
                >
                  <ArrowCounterClockwise
                    aria-hidden="true"
                    className="size-3"
                  />
                  <span>Retry</span>
                </button>
              )}
            </div>
          ) : isBurstReady ? (
            <button
              className="nodrag nopan inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground px-3.5 text-xs font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.97]"
              onClick={() => void retryBurstFrames(burstId)}
              type="button"
            >
              Pick frames
            </button>
          ) : (
            <p className="font-dot text-xs tracking-[0.1em] text-muted-foreground/70 uppercase">
              Waiting for clip
            </p>
          )}
        </div>
      )}
    </div>
  )
})
