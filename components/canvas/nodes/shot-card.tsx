"use client"

import {
  type KeyboardEvent,
  memo,
  type PointerEvent as ReactPointerEvent,
  useRef,
  useState,
} from "react"

import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import {
  type ShotDragPayload,
  type StoryboardDragPayload,
} from "@/components/canvas/nodes/shot-list-dnd"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import {
  AddIcon,
  CameraIcon,
  DeleteIcon,
  DialogueIcon,
  DragHandleIcon,
  ImageModelIcon,
  NextStepIcon,
  PreviousStepIcon,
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

const HEADER_NO_DRAG_SELECTOR = "button, textarea, input, [data-no-drag]"

/** Formats whole seconds as `m:ss`. */
export function formatTimecode(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

/** Pointer drag handlers forwarded from {@link useStoryboardDnd}. */
export interface ShotCardDragHandlers {
  onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void
}

/** Props for {@link ShotCard}. */
export interface ShotCardProps {
  beginDrag: (
    event: ReactPointerEvent<HTMLElement>,
    payload: StoryboardDragPayload,
    previewElement: HTMLElement | null
  ) => void
  dragHandlers: ShotCardDragHandlers
  /** Visual insertion bar edge when another dragged shot is hovering over this card. */
  dropEdge: "after" | "before" | null
  end: number
  frames: readonly DirectorFrameRef[]
  index: number
  /** True when this card is the one currently being dragged. */
  isDragging: boolean
  isFirst: boolean
  /** Highlighted briefly when jumped to from the top runtime bar. */
  isHighlighted: boolean
  isLast: boolean
  /** The Shot List Planner is drafting this shot in the background. */
  isPending: boolean
  /** True when a dragged still from the filmstrip is hovering over this card. */
  isStillDropOver: boolean
  onChange: (id: string, patch: Partial<Omit<ShotListItem, "id">>) => void
  onMove: (id: string, direction: -1 | 1) => void
  onRemove: (id: string) => void
  shot: ShotListItem
  start: number
}

/**
 * Industry-standard storyboard panel: slate header (drag handle, shot number,
 * timecode, duration stepper), full-bleed 16:9 frame with still picker and drop
 * target, and always-visible Action, Camera, and Dialogue fields underneath.
 */
export const ShotCard = memo(function ShotCard({
  beginDrag,
  dragHandlers,
  dropEdge,
  end,
  frames,
  index,
  isDragging,
  isFirst,
  isHighlighted,
  isLast,
  isPending,
  isStillDropOver,
  onChange,
  onMove,
  onRemove,
  shot,
  start,
}: ShotCardProps) {
  const [isStillPickerOpen, setIsStillPickerOpen] = useState(false)
  const cardRef = useRef<HTMLLIElement>(null)

  const shotNumber = String(index + 1).padStart(2, "0")
  const label = `Shot ${index + 1}`
  const timecodeLabel = `${formatTimecode(start)}–${formatTimecode(end)}`
  const stillIndex = frames.findIndex(
    (frame) => frame.imageUrl === shot.frameUrl
  )
  const still = stillIndex >= 0 ? frames[stillIndex] : undefined

  function stepDuration(delta: number) {
    onChange(shot.id, {
      durationSeconds: Math.min(
        DIRECTOR_MAX_DURATION_SECONDS,
        Math.max(SHOT_MIN_DURATION_SECONDS, shot.durationSeconds + delta)
      ),
    })
  }

  function startCardDrag(event: ReactPointerEvent<HTMLElement>) {
    if (
      event.target instanceof Element &&
      event.target.closest(HEADER_NO_DRAG_SELECTOR) &&
      !event.target.closest("[data-drag-handle]")
    ) {
      return
    }
    const payload: ShotDragPayload = {
      action: shot.action,
      durationSeconds: shot.durationSeconds,
      frameUrl: still?.imageUrl,
      fromIndex: index,
      kind: "shot",
      shotId: shot.id,
      timecodeLabel,
    }
    beginDrag(event, payload, cardRef.current)
  }

  function handleGripKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      if (isFirst) return
      event.preventDefault()
      onMove(shot.id, -1)
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      if (isLast) return
      event.preventDefault()
      onMove(shot.id, 1)
    }
  }

  return (
    <li
      className={cn(
        "group/shot relative flex flex-col rounded-tile bg-secondary transition-[opacity,background-color] duration-150 motion-reduce:transition-none",
        isPending && "generating-border",
        isDragging && "bg-card opacity-35",
        dropEdge && "bg-accent",
        (isStillDropOver || isHighlighted) && "halo-selected"
      )}
      data-storyboard-drop-shot={shot.id}
      data-storyboard-shot-index={index}
      id={`shot-${shot.id}`}
      ref={cardRef}
      style={
        isPending ? { "--shimmer-delay": `${index * -280}ms` } : undefined
      }
    >
      {/* Insertion indicator centered in the 10px gutter beside the target panel */}
      {dropEdge && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-2 z-30 w-1 rounded-full bg-primary",
            dropEdge === "before" ? "-left-1.5" : "-right-1.5"
          )}
        />
      )}

      {/* 1. Slate header: grip, shot number, timecode, duration stepper */}
      <div
        className="flex h-8 shrink-0 cursor-grab items-center gap-1.5 px-2 select-none active:cursor-grabbing"
        onPointerDown={startCardDrag}
        {...dragHandlers}
      >
        <button
          aria-label={`Reorder ${label}. Drag or use arrow keys`}
          className="inline-flex size-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-muted-foreground focus-ring [-webkit-user-select:none] select-none transition-colors hover:bg-accent hover:text-foreground active:cursor-grabbing"
          data-drag-handle="true"
          onKeyDown={handleGripKeyDown}
          title="Drag to reorder (or press ← / →)"
          type="button"
        >
          <DragHandleIcon aria-hidden="true" className="size-3.5" />
        </button>

        <span
          aria-hidden="true"
          className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground tabular-nums"
        >
          {shotNumber}
        </span>

        <span className="truncate text-xs text-muted-foreground tabular-nums">
          {timecodeLabel}
        </span>

        <div
          aria-label={`${label} duration`}
          className="ml-auto flex shrink-0 items-center gap-0.5 rounded-full bg-card p-0.5"
          data-no-drag="true"
          role="group"
        >
          <Button
            aria-label={`Shorten ${label}`}
            className="size-5"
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
            className="w-6 text-center text-xs tabular-nums"
          >
            {shot.durationSeconds}s
          </span>
          <Button
            aria-label={`Lengthen ${label}`}
            className="size-5"
            disabled={shot.durationSeconds >= DIRECTOR_MAX_DURATION_SECONDS}
            onClick={() => stepDuration(1)}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <AddIcon aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* 2. Full-bleed 16:9 storyboard visual frame */}
      <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-card">
        {still ? (
          <ProgressiveImage
            alt={`${label} storyboard still: ${still.caption}`}
            height={480}
            sizes="300px"
            src={still.imageUrl}
            width={854}
          />
        ) : (
          <div className="dot-matrix-grid absolute inset-0 flex flex-col items-center justify-center gap-1 px-4 text-center">
            <ImageModelIcon
              aria-hidden="true"
              className="size-4 text-muted-foreground/70"
            />
            <span className="text-xs text-muted-foreground">
              {frames.length > 0
                ? "Drop a still or pick"
                : "Pin stills in 09—Selects"}
            </span>
          </div>
        )}

        {/* Top-left frame status / still slate badge */}
        <div className="pointer-events-none absolute top-2 left-2 z-10 flex items-center gap-1">
          {isPending ? (
            <Badge className="bg-card" variant="flat">
              <Spinner size="xs" />
              <span className="text-shimmer">Writing…</span>
            </Badge>
          ) : still ? (
            <Badge variant="overlay">
              {`Still ${stillIndex + 1} · ${still.timestampSeconds.toFixed(1)}s`}
            </Badge>
          ) : null}
          {shot.autoFor && !shot.isEdited && !isPending && (
            <Badge variant={still ? "overlay" : "quiet"}>Auto</Badge>
          )}
        </div>

        {/* Top-right hover/focus action tray: move earlier, move later, delete */}
        <div className="canvas-detail absolute top-2 right-2 z-20 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-focus-within/shot:opacity-100 group-hover/shot:opacity-100 pointer-coarse:opacity-100">
          <Button
            aria-label={`Move ${label} earlier`}
            disabled={isFirst}
            onClick={() => onMove(shot.id, -1)}
            size="icon-xs"
            title="Move earlier"
            type="button"
            variant="raised"
          >
            <PreviousStepIcon aria-hidden="true" />
          </Button>
          <Button
            aria-label={`Move ${label} later`}
            disabled={isLast}
            onClick={() => onMove(shot.id, 1)}
            size="icon-xs"
            title="Move later"
            type="button"
            variant="raised"
          >
            <NextStepIcon aria-hidden="true" />
          </Button>
          <Button
            aria-label={`Delete ${label}`}
            className="hover:text-destructive"
            onClick={() => onRemove(shot.id)}
            size="icon-xs"
            title="Delete shot"
            type="button"
            variant="raised"
          >
            <DeleteIcon aria-hidden="true" />
          </Button>
        </div>

        {/* Bottom-right visual still picker popover (accessible click alternative to drag-and-drop) */}
        {frames.length > 0 && (
          <div
            className={cn(
              "canvas-detail absolute right-2 bottom-2 z-20 transition-opacity duration-150",
              still &&
                !isStillPickerOpen &&
                "opacity-0 group-focus-within/shot:opacity-100 group-hover/shot:opacity-100 pointer-coarse:opacity-100"
            )}
          >
            <Popover
              onOpenChange={setIsStillPickerOpen}
              open={isStillPickerOpen}
            >
              <PopoverTrigger
                render={
                  <Button
                    aria-label={
                      still
                        ? `Change storyboard still for ${label}`
                        : `Pick storyboard still for ${label}`
                    }
                    size="xs"
                    type="button"
                    variant="raised"
                  />
                }
              >
                <ImageModelIcon aria-hidden="true" />
                <span>{still ? "Swap still" : "Pick still"}</span>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="nodrag nopan w-72 space-y-2 p-2.5"
                side="bottom"
                sideOffset={6}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-foreground">
                    {label} still
                  </span>
                  {still && (
                    <Button
                      onClick={() => {
                        onChange(shot.id, { frameUrl: undefined })
                        setIsStillPickerOpen(false)
                      }}
                      size="xs"
                      type="button"
                      variant="ghost"
                    >
                      Clear
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {frames.map((frame, frameIndex) => {
                    const isPicked = frame.imageUrl === shot.frameUrl
                    return (
                      <button
                        aria-pressed={isPicked}
                        className={cn(
                          "group/pick relative aspect-video overflow-hidden rounded-inset bg-card text-left focus-ring transition-opacity",
                          isPicked && "halo-selected"
                        )}
                        key={frame.imageUrl}
                        onClick={() => {
                          onChange(shot.id, {
                            frameUrl: isPicked ? undefined : frame.imageUrl,
                          })
                          setIsStillPickerOpen(false)
                        }}
                        title={frame.caption}
                        type="button"
                      >
                        <ProgressiveImage
                          alt={`Still ${frameIndex + 1}: ${frame.caption}`}
                          height={180}
                          sizes="130px"
                          src={frame.imageUrl}
                          width={320}
                        />
                        <Badge
                          className="pointer-events-none absolute top-1 left-1 h-5 px-1.5"
                          variant={isPicked ? "solid" : "overlay"}
                        >
                          {`${frameIndex + 1} · ${frame.timestampSeconds.toFixed(1)}s`}
                        </Badge>
                      </button>
                    )
                  })}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        )}

        {/* Drop-still visual confirmation overlay */}
        {isStillDropOver && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-scrim backdrop-blur-xs"
          >
            <Badge variant="solid">Drop to assign still</Badge>
          </div>
        )}
      </div>

      {/* 3. Industry-standard script block: Action, Camera, Dialogue */}
      <div className="flex flex-1 flex-col gap-1.5 p-2">
        <Textarea
          aria-busy={isPending}
          aria-label={`${label} action`}
          className="nowheel h-[52px] rounded-inset px-2.5 py-1.5 leading-4"
          disabled={isPending}
          maxLength={SHOT_ACTION_MAX_LENGTH}
          onChange={(event) =>
            onChange(shot.id, { action: event.target.value })
          }
          placeholder={
            isPending
              ? "Writing this shot…"
              : "Action: who does what, how the shot ends…"
          }
          value={shot.action}
        />

        <div className="flex h-7 items-center gap-1.5 rounded-inset bg-raised px-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
          <CameraIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <textarea
            aria-label={`${label} camera and framing`}
            className="nowheel h-full min-w-0 flex-1 resize-none bg-transparent py-1.5 text-xs leading-4 text-foreground outline-none placeholder:text-muted-foreground disabled:pointer-events-none disabled:opacity-40"
            disabled={isPending}
            maxLength={SHOT_CAMERA_MAX_LENGTH}
            onChange={(event) =>
              onChange(shot.id, { camera: event.target.value })
            }
            placeholder="Camera: size, angle, move"
            rows={1}
            value={shot.camera}
          />
        </div>

        <div className="flex h-7 items-center gap-1.5 rounded-inset bg-raised px-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
          <DialogueIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <textarea
            aria-label={`${label} dialogue`}
            className="nowheel h-full min-w-0 flex-1 resize-none bg-transparent py-1.5 text-xs leading-4 text-foreground outline-none placeholder:text-muted-foreground disabled:pointer-events-none disabled:opacity-40"
            disabled={isPending}
            maxLength={SHOT_DIALOGUE_MAX_LENGTH}
            onChange={(event) =>
              onChange(shot.id, { dialogue: event.target.value })
            }
            placeholder="Dialogue: Name: line"
            rows={1}
            value={shot.dialogue}
          />
        </div>
      </div>
    </li>
  )
})
