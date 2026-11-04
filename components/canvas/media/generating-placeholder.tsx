"use client"

import { memo, useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { LiveDot } from "@/components/ui/live-dot"
import { ErrorIcon, RegenerateIcon } from "@/lib/icons"
import { cn } from "@/lib/utils"

/** Props for {@link GeneratingPlaceholder}. */
export interface GeneratingPlaceholderProps {
  /** Aspect ratio container class (`"aspect-[3/4]"`, `"aspect-video"`, or `"h-full"`). */
  aspectClassName?: string
  /** Optional source image URL (unused in minimal UI, kept for prop compatibility). */
  backdropImageUrl?: string | null
  /** Short code badge (`"01"`, `"A"`). */
  code: string
  /** Error message when `mode === "error"`. */
  error?: string
  /** Whether to render fine metadata details (false when zoomed far out). */
  isDetailVisible?: boolean
  /** Visual state of the placeholder tile. */
  mode: "directing" | "error" | "generating" | "idle"
  /** Optional model badge (unused in minimal UI, kept for prop compatibility). */
  modelBadge?: string
  /** Callback to retry a failed asset. */
  onRetry?: () => void
  /** Epoch milliseconds when generation started, used for the live elapsed counter. */
  startedAt?: number
  /** Tile title, used only for the busy indicator's accessible label; the visible caption lives in the tile footer. */
  title?: string
}

/** Live `12s` counter since `startedAt`; also used in tile footers for background renders. */
export function ElapsedTimer({ startedAt }: { startedAt?: number }) {
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    startedAt ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0
  )

  useEffect(() => {
    if (!startedAt) return
    const update = () => {
      setElapsedSeconds(
        Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
      )
    }
    update()
    const id = window.setInterval(update, 1000)
    return () => window.clearInterval(id)
  }, [startedAt])

  return (
    <span className="text-xs text-muted-foreground tabular-nums">
      {elapsedSeconds}s
    </span>
  )
}

/**
 * Flat tonal stand-in for a tile's media frame, with a code label and the
 * shared signal-red live dot while work is running.
 * It fills only the frame the finished image or video will occupy; the caption
 * belongs to the tile footer so the tile keeps its shape when media arrives.
 */
export const GeneratingPlaceholder = memo(function GeneratingPlaceholder({
  aspectClassName = "aspect-[3/4]",
  code,
  error,
  isDetailVisible = true,
  mode,
  onRetry,
  startedAt,
  title,
}: GeneratingPlaceholderProps) {
  const isBusy = mode === "directing" || mode === "generating"

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-secondary select-none",
        isBusy && "dot-matrix-grid",
        aspectClassName
      )}
    >
      {/* Inset matches the finished tile's corner badge (top-2.5 left-2.5) and action tray (right-2.5) */}
      <div className="relative z-10 flex h-full flex-col p-2.5">
        <div className="flex h-6 shrink-0 items-center justify-between gap-2 px-2.5">
          <span
            className={cn(
              "inline-flex items-center gap-2 text-xs font-medium tabular-nums",
              isBusy
                ? "text-foreground"
                : mode === "error"
                  ? "text-destructive"
                  : "text-muted-foreground"
            )}
          >
            {isBusy && <LiveDot label={`Generating ${title ?? code}`} />}
            <span>{code}</span>
          </span>

          {isDetailVisible && isBusy && <ElapsedTimer startedAt={startedAt} />}
        </div>

        {mode === "error" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-3 text-center">
            <ErrorIcon aria-hidden="true" className="size-5 text-destructive" />
            {isDetailVisible && (
              <>
                <p className="line-clamp-2 text-xs text-destructive">
                  {error ?? "Generation failed"}
                </p>
                {onRetry && (
                  <Button
                    className="nodrag nopan"
                    onClick={(event) => {
                      event.stopPropagation()
                      onRetry()
                    }}
                    size="sm"
                  >
                    <RegenerateIcon aria-hidden="true" />
                    <span>Retry</span>
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
})
