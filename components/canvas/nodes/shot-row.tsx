"use client"

import { memo, useState } from "react"

import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { FRAME_TILE_WIDTH } from "@/lib/canvas/layout"
import {
  AddIcon,
  DeleteIcon,
  ExpandIcon,
  MoveDownIcon,
  MoveUpIcon,
  ZoomOutIcon,
} from "@/lib/icons"
import {
  DIRECTOR_MAX_DURATION_SECONDS,
  SHOT_ACTION_MAX_LENGTH,
  SHOT_CAMERA_MAX_LENGTH,
  SHOT_DIALOGUE_MAX_LENGTH,
  SHOT_MIN_DURATION_SECONDS,
} from "@/lib/pipeline/constants"
import type { DirectorFrameRef, ShotListItem } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Formats whole seconds as `m:ss`. */
function formatTimecode(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

/** Props for {@link ShotRow}. */
interface ShotRowProps {
  end: number
  frames: readonly DirectorFrameRef[]
  index: number
  isFirst: boolean
  isLast: boolean
  /** The planner is writing this shot in the background. */
  isPending: boolean
  onChange: (id: string, patch: Partial<Omit<ShotListItem, "id">>) => void
  onMove: (id: string, direction: -1 | 1) => void
  onRemove: (id: string) => void
  shot: ShotListItem
  start: number
}

/**
 * One storyboard entry on the timeline rail: its timecode, a storyboard still
 * picked from the selected stills, the action, a duration stepper, and
 * collapsible dialogue and camera fields.
 */
export const ShotRow = memo(function ShotRow({
  end,
  frames,
  index,
  isFirst,
  isLast,
  isPending,
  onChange,
  onMove,
  onRemove,
  shot,
  start,
}: ShotRowProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const label = `Shot ${index + 1}`
  const stillIndex = frames.findIndex(
    (frame) => frame.imageUrl === shot.frameUrl
  )
  const still = stillIndex >= 0 ? frames[stillIndex] : undefined
  const dialogue = shot.dialogue.trim()
  const camera = shot.camera.trim()

  function stepDuration(delta: number) {
    onChange(shot.id, {
      durationSeconds: Math.min(
        DIRECTOR_MAX_DURATION_SECONDS,
        Math.max(SHOT_MIN_DURATION_SECONDS, shot.durationSeconds + delta)
      ),
    })
  }

  return (
    <li className="group/shot relative pl-8" id={`shot-${shot.id}`}>
      {!isLast && (
        <span
          aria-hidden="true"
          className="bg-border absolute top-8 -bottom-2 left-[11px] w-px"
        />
      )}
      <span
        aria-hidden="true"
        className="absolute top-2.5 left-0 inline-flex size-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground tabular-nums"
      >
        {index + 1}
      </span>

      <div
        className={cn(
          "space-y-2 rounded-field bg-secondary p-2.5",
          isPending && "generating-border"
        )}
        style={
          isPending ? { "--shimmer-delay": `${index * -280}ms` } : undefined
        }
      >
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatTimecode(start)}–{formatTimecode(end)}
          </span>
          {isPending && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2 py-0.5 text-xs text-foreground">
              <Spinner size="xs" />
              <span className="text-shimmer">Writing…</span>
            </span>
          )}
          {shot.autoFor && !shot.isEdited && !isPending && (
            <span className="rounded-full bg-card px-1.5 text-xs text-muted-foreground">
              Auto
            </span>
          )}

          <div
            aria-label={`${label} duration`}
            className="flex items-center gap-0.5 rounded-full bg-card p-0.5"
            role="group"
          >
            <Button
              aria-label={`Shorten ${label}`}
              disabled={shot.durationSeconds <= SHOT_MIN_DURATION_SECONDS}
              onClick={() => stepDuration(-1)}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <ZoomOutIcon aria-hidden="true" />
            </Button>
            <span
              aria-live="polite"
              className="w-8 text-center text-xs tabular-nums"
            >
              {shot.durationSeconds}s
            </span>
            <Button
              aria-label={`Lengthen ${label}`}
              disabled={shot.durationSeconds >= DIRECTOR_MAX_DURATION_SECONDS}
              onClick={() => stepDuration(1)}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <AddIcon aria-hidden="true" />
            </Button>
          </div>

          <div className="ml-auto flex items-center gap-0.5 opacity-0 transition-opacity group-focus-within/shot:opacity-100 group-hover/shot:opacity-100 pointer-coarse:opacity-100">
            <Button
              aria-label={`Move ${label} up`}
              disabled={isFirst}
              onClick={() => onMove(shot.id, -1)}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <MoveUpIcon aria-hidden="true" />
            </Button>
            <Button
              aria-label={`Move ${label} down`}
              disabled={isLast}
              onClick={() => onMove(shot.id, 1)}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <MoveDownIcon aria-hidden="true" />
            </Button>
            <Button
              aria-label={`Delete ${label}`}
              onClick={() => onRemove(shot.id)}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <DeleteIcon aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="flex gap-2.5">
          <div
            className="shrink-0 space-y-1.5"
            style={{ width: FRAME_TILE_WIDTH }}
          >
            <div className="relative aspect-video overflow-hidden rounded-field bg-card">
              {still && (
                <ProgressiveImage
                  alt={`${label} storyboard still: ${still.caption}`}
                  height={480}
                  sizes="195px"
                  src={still.imageUrl}
                  width={854}
                />
              )}
              {still && (
                <>
                  <Badge
                    className="pointer-events-none absolute top-1.5 left-1.5"
                    variant="solid"
                  >
                    {stillIndex + 1}
                  </Badge>
                  <Badge
                    className="pointer-events-none absolute top-1.5 right-1.5"
                    variant="solid"
                  >
                    {`${still.timestampSeconds.toFixed(2)}s`}
                  </Badge>
                </>
              )}
              {!still && (
                <span className="absolute inset-0 flex items-center justify-center px-2 text-center text-xs leading-tight text-muted-foreground">
                  {frames.length > 0 ? "No still" : "Select stills"}
                </span>
              )}
            </div>
            {frames.length > 0 && (
              <div
                aria-label={`${label} storyboard still`}
                className="flex flex-wrap gap-1"
                role="radiogroup"
              >
                {frames.map((frame, frameIndex) => {
                  const isPicked = frame.imageUrl === shot.frameUrl
                  return (
                    <button
                      aria-checked={isPicked}
                      aria-label={`Use still ${frameIndex + 1} for ${label}`}
                      className={cn(
                        "inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-xs tabular-nums transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40",
                        isPicked
                          ? "bg-primary text-primary-foreground"
                          : "bg-card text-muted-foreground hover:text-foreground"
                      )}
                      key={frame.imageUrl}
                      onClick={() =>
                        onChange(shot.id, {
                          frameUrl: isPicked ? undefined : frame.imageUrl,
                        })
                      }
                      role="radio"
                      type="button"
                    >
                      {frameIndex + 1}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <Textarea
              aria-busy={isPending}
              aria-label={`${label} action`}
              className="nowheel h-24"
              disabled={isPending}
              maxLength={SHOT_ACTION_MAX_LENGTH}
              onChange={(event) =>
                onChange(shot.id, { action: event.target.value })
              }
              placeholder={
                isPending
                  ? "Writing this shot…"
                  : "Action: who does what, and how the shot ends…"
              }
              value={shot.action}
            />

            <button
              aria-expanded={isExpanded}
              className="flex w-full cursor-pointer items-center gap-1.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onClick={() => setIsExpanded((prev) => !prev)}
              type="button"
            >
              <ExpandIcon
                aria-hidden="true"
                className={cn(
                  "size-3 shrink-0 transition-transform",
                  isExpanded && "rotate-180"
                )}
              />
              <span className="min-w-0 truncate">
                {dialogue || camera
                  ? [dialogue && `“${dialogue.split("\n")[0]}”`, camera]
                      .filter(Boolean)
                      .join(" · ")
                  : "Dialogue and camera"}
              </span>
            </button>
          </div>
        </div>

        {isExpanded && (
          <div className="grid grid-cols-2 gap-1.5">
            <Textarea
              aria-label={`${label} dialogue`}
              className="nowheel h-14"
              maxLength={SHOT_DIALOGUE_MAX_LENGTH}
              onChange={(event) =>
                onChange(shot.id, { dialogue: event.target.value })
              }
              placeholder="Dialogue: Name: line"
              value={shot.dialogue}
            />
            <Textarea
              aria-label={`${label} camera and framing`}
              className="nowheel h-14"
              maxLength={SHOT_CAMERA_MAX_LENGTH}
              onChange={(event) =>
                onChange(shot.id, { camera: event.target.value })
              }
              placeholder="Camera: size, angle, placement, move"
              value={shot.camera}
            />
          </div>
        )}
      </div>
    </li>
  )
})
