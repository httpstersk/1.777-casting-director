"use client"

import { memo, useEffect, useState } from "react"

import { StepAction } from "@/components/canvas/step-action/step-action"
import { Spinner } from "@/components/ui/spinner"
import { ErrorIcon, RegenerateIcon } from "@/lib/icons"
import { cn, getCodeShimmerDelayMs, isSafeMediaSrc } from "@/lib/utils"

/** Props for {@link GeneratingPlaceholder}. */
export interface GeneratingPlaceholderProps {
  /** Aspect ratio container class (`"aspect-[3/4]"`, `"aspect-video"`, or `"h-full"`). */
  aspectClassName?: string
  /** Optional source image URL softly veiled under the shimmer while work is running. */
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

function resolveCodePillTone(mode: GeneratingPlaceholderProps["mode"]): string {
  if (mode === "directing" || mode === "generating") {
    return "bg-card/85 text-foreground backdrop-blur-xs"
  }
  if (mode === "error") {
    return "bg-destructive/10 text-destructive"
  }
  return "text-muted-foreground"
}

function PlaceholderBackdrop({
  imageUrl,
  mode,
}: {
  imageUrl: string | null | undefined
  mode: GeneratingPlaceholderProps["mode"]
}) {
  if (mode !== "directing" && mode !== "generating") return null
  if (!imageUrl || !isSafeMediaSrc(imageUrl)) return null

  return (
    // Decorative blurred backdrop renders data URIs and local generated media directly.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt=""
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover blur-sm saturate-50 transition-opacity duration-500",
        mode === "generating"
          ? "opacity-15 dark:opacity-20"
          : "opacity-8 dark:opacity-12"
      )}
      decoding="async"
      src={imageUrl}
    />
  )
}

function PlaceholderErrorBody({
  error,
  isDetailVisible,
  onRetry,
}: {
  error: string | undefined
  isDetailVisible: boolean
  onRetry: (() => void) | undefined
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-3 text-center">
      <ErrorIcon aria-hidden="true" className="size-5 text-destructive" />
      {isDetailVisible && (
        <>
          <p className="line-clamp-2 text-xs text-destructive">
            {error ?? "Generation failed"}
          </p>
          {onRetry && (
            <StepAction
              className="nodrag nopan"
              icon={<RegenerateIcon aria-hidden="true" />}
              onClick={(event) => {
                event.stopPropagation()
                onRetry()
              }}
              size="compact"
            >
              Retry
            </StepAction>
          )}
        </>
      )}
    </div>
  )
}

/**
 * Luminous stand-in for a tile's media frame while work is queued, directing,
 * or rendering: a veiled reference backdrop, dot-matrix grain, and a compositor
 * shimmer sweep paired with the parent tile's animated specular border.
 * It fills only the frame the finished image or video will occupy; the caption
 * belongs to the tile footer so the tile keeps its shape when media arrives.
 */
export const GeneratingPlaceholder = memo(function GeneratingPlaceholder({
  aspectClassName = "aspect-[3/4]",
  backdropImageUrl,
  code,
  error,
  isDetailVisible = true,
  mode,
  onRetry,
  startedAt,
  title,
}: GeneratingPlaceholderProps) {
  const isBusy = mode === "directing" || mode === "generating"
  const shimmerDelayMs = getCodeShimmerDelayMs(code)

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-secondary select-none",
        isBusy && "dot-matrix-grid",
        aspectClassName
      )}
      data-generating={isBusy ? "" : undefined}
      style={
        isBusy
          ? {
              "--shimmer-delay": `${shimmerDelayMs}ms`,
              "--shimmer-duration": mode === "directing" ? "2.8s" : "2.1s",
            }
          : undefined
      }
    >
      <PlaceholderBackdrop imageUrl={backdropImageUrl} mode={mode} />

      {isBusy && <div aria-hidden="true" className="canvas-shimmer-sweep" />}

      {/* Inset matches the finished tile's corner badge (top-2.5 left-2.5) and action tray (right-2.5) */}
      <div className="relative z-10 flex h-full flex-col p-2.5">
        <div className="flex h-6 shrink-0 items-center justify-between gap-2">
          <span
            className={cn(
              "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium tabular-nums transition-colors",
              resolveCodePillTone(mode)
            )}
          >
            {isBusy && (
              <Spinner label={`Generating ${title ?? code}`} size="sm" />
            )}
            <span>{code}</span>
          </span>

          {isDetailVisible && isBusy && (
            <span className="inline-flex h-6 items-center rounded-full bg-card/75 px-2 backdrop-blur-xs">
              <ElapsedTimer startedAt={startedAt} />
            </span>
          )}
        </div>

        {mode === "error" && (
          <PlaceholderErrorBody
            error={error}
            isDetailVisible={isDetailVisible}
            onRetry={onRetry}
          />
        )}
      </div>
    </div>
  )
})
