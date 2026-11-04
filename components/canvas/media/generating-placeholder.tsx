"use client"

import { ArrowCounterClockwise, WarningCircle } from "@phosphor-icons/react"
import { memo, useEffect, useState } from "react"

import { cn } from "@/lib/utils"

/** Props for {@link GeneratingPlaceholder}. */
export interface GeneratingPlaceholderProps {
  /** Aspect ratio container class (`"aspect-[3/4]"` or `"aspect-video"`). */
  aspectClassName?: string
  /** Optional blur-up source image URL (e.g. source portrait for a sheet, or scene still for a burst). */
  backdropImageUrl?: string | null
  /** Short code badge (`"01"`, `"A"`, `"CAST 1"`). */
  code: string
  /** Error message when `mode === "error"`. */
  error?: string
  /** Whether to render fine metadata details (false when zoomed far out). */
  isDetailVisible?: boolean
  /** Visual state of the placeholder tile. */
  mode: "directing" | "error" | "generating" | "idle"
  /** Short model badge shown during generation. */
  modelBadge?: string
  /** Callback to retry a failed asset. */
  onRetry?: () => void
  /** Epoch milliseconds when generation started, used for the live elapsed counter. */
  startedAt?: number
  /** Secondary subtitle or status hint. */
  subtitle?: string
  /** Primary title or archetype label. */
  title: string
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
    <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
      {elapsedSeconds}s
    </span>
  )
}

/**
 * Theme-aware canvas tile placeholder supporting idle ghost framing,
 * agent-directing shimmer, blur-up asset generation with elapsed timer,
 * and inline error recovery.
 */
export const GeneratingPlaceholder = memo(function GeneratingPlaceholder({
  aspectClassName = "aspect-[3/4]",
  backdropImageUrl,
  code,
  error,
  isDetailVisible = true,
  mode,
  modelBadge,
  onRetry,
  startedAt,
  subtitle,
  title,
}: GeneratingPlaceholderProps) {
  const isBusy = mode === "directing" || mode === "generating"

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-secondary/45 select-none",
        aspectClassName
      )}
    >
      {/* Optional blur-up reference backdrop during sheet or burst generation */}
      {backdropImageUrl && isBusy && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-xl"
          decoding="async"
          src={backdropImageUrl}
        />
      )}

      {/* Subtle photographic viewfinder corner marks */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2.5 border border-dashed border-foreground/10"
      />

      {/* Compositor-only diagonal shimmer sweep when active */}
      {isBusy && (
        <div
          aria-hidden="true"
          className="canvas-shimmer-sweep pointer-events-none absolute inset-0"
        />
      )}

      {/* Top status bar inside the media frame */}
      <div className="relative z-10 flex h-full flex-col justify-between p-3">
        <div className="flex items-center justify-between gap-1.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums",
              isBusy
                ? "bg-background/85 text-foreground backdrop-blur-xs"
                : mode === "error"
                  ? "bg-destructive/15 text-destructive"
                  : "bg-background/60 text-muted-foreground"
            )}
          >
            {isBusy && (
              <progress
                aria-label={`Generating ${title}`}
                className="loading-spinner"
              />
            )}
            <span>{code}</span>
          </span>

          {isDetailVisible && isBusy && <ElapsedTimer startedAt={startedAt} />}
        </div>

        {/* Center state message or error action */}
        {mode === "error" ? (
          <div className="my-auto flex flex-col items-center justify-center gap-2 px-2 text-center">
            <WarningCircle
              aria-hidden="true"
              className="size-5 text-destructive"
            />
            {isDetailVisible && (
              <>
                <p className="line-clamp-2 font-mono text-[11px] text-destructive">
                  {error ?? "Generation failed"}
                </p>
                {onRetry && (
                  <button
                    className="nodrag nopan inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-foreground transition-transform hover:bg-secondary active:scale-[0.97]"
                    onClick={(event) => {
                      event.stopPropagation()
                      onRetry()
                    }}
                    type="button"
                  >
                    <ArrowCounterClockwise
                      aria-hidden="true"
                      className="size-3"
                    />
                    <span>Retry</span>
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          isDetailVisible && (
            <div className="space-y-1">
              {modelBadge && isBusy && (
                <span className="inline-block rounded-sm bg-background/80 px-1.5 py-0.5 font-mono text-[9px] tracking-tight text-muted-foreground uppercase backdrop-blur-xs">
                  {modelBadge}
                </span>
              )}
              <p
                className={cn(
                  "truncate text-xs font-medium",
                  isBusy ? "text-foreground" : "text-muted-foreground/75"
                )}
              >
                {title}
              </p>
              {subtitle && (
                <p className="line-clamp-2 font-mono text-[10px] leading-snug text-muted-foreground">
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
