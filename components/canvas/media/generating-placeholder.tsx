"use client"

import { ArrowCounterClockwise, WarningCircle } from "@phosphor-icons/react"
import { memo, useEffect, useState } from "react"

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
  /** Secondary subtitle or status hint. */
  subtitle?: string
  /** Primary title shown on the placeholder. */
  title?: string
}

function ElapsedTimer({ startedAt }: { startedAt?: number }) {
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
    <span className="font-dot text-xs tracking-wider text-muted-foreground uppercase tabular-nums">
      {elapsedSeconds}s
    </span>
  )
}

/**
 * Flat matte architectural placeholder with Nothing-style dot-matrix typography,
 * crimson active indicator dot, and bold grotesque titles (zero gradients, zero shadows).
 */
export const GeneratingPlaceholder = memo(function GeneratingPlaceholder({
  aspectClassName = "aspect-[3/4]",
  code,
  error,
  isDetailVisible = true,
  mode,
  onRetry,
  startedAt,
  subtitle,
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
      {/* Top status bar inside the media frame */}
      <div className="relative z-10 flex h-full flex-col justify-between p-4">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-2 font-dot text-sm tracking-[0.1em] uppercase tabular-nums",
              isBusy
                ? "text-foreground"
                : mode === "error"
                  ? "text-destructive"
                  : "text-muted-foreground/65"
            )}
          >
            {isBusy && (
              <span
                aria-label={`Generating ${title ?? code}`}
                className="size-2 animate-pulse rounded-full bg-signal"
              />
            )}
            <span>{code}</span>
          </span>

          {isDetailVisible && isBusy && <ElapsedTimer startedAt={startedAt} />}
        </div>

        {/* Center error state or bottom caption */}
        {mode === "error" ? (
          <div className="my-auto flex flex-col items-center justify-center gap-2.5 px-3 text-center">
            <WarningCircle
              aria-hidden="true"
              className="size-5 text-destructive"
            />
            {isDetailVisible && (
              <>
                <p className="line-clamp-2 text-[11px] font-medium text-destructive">
                  {error ?? "Generation failed"}
                </p>
                {onRetry && (
                  <button
                    className="nodrag nopan inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground px-3.5 text-xs font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.96]"
                    onClick={(event) => {
                      event.stopPropagation()
                      onRetry()
                    }}
                    type="button"
                  >
                    <ArrowCounterClockwise
                      aria-hidden="true"
                      className="size-3.5"
                    />
                    <span>Retry</span>
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          isDetailVisible &&
          (title || subtitle) && (
            <div className="space-y-0.5">
              {title && (
                <p
                  className={cn(
                    "truncate text-sm font-bold tracking-[-0.02em]",
                    isBusy ? "text-foreground" : "text-foreground/85"
                  )}
                >
                  {title}
                </p>
              )}
              {subtitle && (
                <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                  {subtitle}
                </p>
              )}
            </div>
          )
        )}
      </div>
    </div>
  )
})
