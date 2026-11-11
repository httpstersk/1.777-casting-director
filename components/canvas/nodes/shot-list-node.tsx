"use client"

import { useAtom, useAtomValue } from "jotai"
import { memo, useState } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import {
  burstRunAtom,
  directorDurationAtom,
  directorFramesAtom,
  shotListAtom,
  shotListErrorAtom,
  shotListStatusAtom,
} from "@/lib/atoms"
import { FRAME_TILE_WIDTH } from "@/lib/canvas/layout"
import {
  AddIcon,
  DeleteIcon,
  ExpandIcon,
  MoveDownIcon,
  MoveUpIcon,
  RegenerateIcon,
  ZoomOutIcon,
} from "@/lib/icons"
import {
  DIRECTOR_MAX_DURATION_SECONDS,
  SHOT_ACTION_MAX_LENGTH,
  SHOT_CAMERA_MAX_LENGTH,
  SHOT_DIALOGUE_MAX_LENGTH,
  SHOT_LIST_MAX_SHOTS,
  SHOT_MIN_DURATION_SECONDS,
} from "@/lib/pipeline/constants"
import {
  getMaxSlotCount,
  getSlotSignature,
  getSlotUrls,
  shotNeedsDraft,
} from "@/lib/pipeline/shot-slots"
import type { DirectorFrameRef, ShotListItem } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Formats whole seconds as `m:ss`. */
function formatTimecode(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

/** Props for {@link ShotRow}. */
interface ShotRowProps {
  disabled: boolean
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
const ShotRow = memo(function ShotRow({
  disabled,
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
              disabled={
                disabled || shot.durationSeconds <= SHOT_MIN_DURATION_SECONDS
              }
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
              disabled={
                disabled ||
                shot.durationSeconds >= DIRECTOR_MAX_DURATION_SECONDS
              }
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
              disabled={disabled || isFirst}
              onClick={() => onMove(shot.id, -1)}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <MoveUpIcon aria-hidden="true" />
            </Button>
            <Button
              aria-label={`Move ${label} down`}
              disabled={disabled || isLast}
              onClick={() => onMove(shot.id, 1)}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <MoveDownIcon aria-hidden="true" />
            </Button>
            <Button
              aria-label={`Delete ${label}`}
              disabled={disabled}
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
                      disabled={disabled}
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
              disabled={disabled || isPending}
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
              disabled={disabled}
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
              disabled={disabled}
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

/** Creates an empty shot, 3 seconds long. */
function createBlankShot(): ShotListItem {
  return {
    action: "",
    camera: "",
    dialogue: "",
    durationSeconds: SHOT_MIN_DURATION_SECONDS,
    id: crypto.randomUUID(),
  }
}

/** Props for {@link DurationBar}. */
interface DurationBarProps {
  duration: number
  shots: readonly ShotListItem[]
  total: number
}

/** Segmented runtime bar: one segment per shot, sized by its duration; clicking one jumps to that shot. */
function DurationBar({ duration, shots, total }: DurationBarProps) {
  const isOnTarget = total === duration

  return (
    <div className="shrink-0 space-y-1">
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {shots.map((shot, index) => (
          <button
            aria-label={`Go to shot ${index + 1}, ${shot.durationSeconds} seconds`}
            className={cn(
              "h-full min-w-1 cursor-pointer transition-opacity hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
              isOnTarget ? "bg-primary" : "bg-destructive",
              index % 2 === 1 && "opacity-60"
            )}
            key={shot.id}
            onClick={() =>
              document
                .getElementById(`shot-${shot.id}`)
                ?.scrollIntoView({ behavior: "smooth", block: "nearest" })
            }
            style={{ flexGrow: shot.durationSeconds }}
            type="button"
          />
        ))}
        {total < duration && (
          <span
            aria-hidden="true"
            className="h-full bg-card"
            style={{ flexGrow: duration - total }}
          />
        )}
      </div>
      <p
        className={cn(
          "text-xs tabular-nums",
          isOnTarget ? "text-muted-foreground" : "text-destructive"
        )}
        role={isOnTarget ? undefined : "status"}
      >
        {total}s of {duration}s
        {!isOnTarget &&
          (total > duration
            ? ` · ${total - duration}s over, the Director will trim the last shots`
            : ` · ${duration - total}s short, the Director will stretch the last shots`)}
      </p>
    </div>
  )
}

/**
 * Step 10 · Storyboard editor inside `group-shotlist`.
 * Shows the stills picked in `08 · Selects`, then a timeline of 3 to 5 shots
 * the Shot List Planner drafts from them. Each shot can take one still as its
 * storyboard frame, and its action, dialogue, camera, and duration stay
 * editable. The Director builds its multi-shot cut from this list.
 */
export const ShotListNode = memo(function ShotListNode() {
  const { draftShotList } = useCanvasActions()

  const [shots, setShots] = useAtom(shotListAtom)
  const status = useAtomValue(shotListStatusAtom)
  const error = useAtomValue(shotListErrorAtom)
  const frames = useAtomValue(directorFramesAtom)
  const burstRun = useAtomValue(burstRunAtom)
  const duration = useAtomValue(directorDurationAtom)

  const isDrafting = status === "drafting"
  const slotUrls = getSlotUrls(
    frames.map((frame) => frame.imageUrl),
    duration
  )
  const signature = getSlotSignature(slotUrls)
  const hiddenStillCount = frames.length - getMaxSlotCount(duration)
  const sheetCount = burstRun?.inputs?.characterSheets.length ?? 0
  const canDraft = !isDrafting && frames.length > 0 && sheetCount > 0
  const total = shots.reduce((sum, shot) => sum + shot.durationSeconds, 0)

  function patchShot(id: string, patch: Partial<Omit<ShotListItem, "id">>) {
    setShots((prev) =>
      prev.map((shot) =>
        shot.id === id ? { ...shot, ...patch, isEdited: true } : shot
      )
    )
  }

  function moveShot(id: string, direction: -1 | 1) {
    setShots((prev) => {
      const from = prev.findIndex((shot) => shot.id === id)
      const to = from + direction
      if (from < 0 || to < 0 || to >= prev.length) return prev
      const next = [...prev]
      next.splice(to, 0, next.splice(from, 1)[0]!)
      return next
    })
  }

  function removeShot(id: string) {
    setShots((prev) => prev.filter((shot) => shot.id !== id))
  }

  function addShot() {
    setShots((prev) =>
      prev.length >= SHOT_LIST_MAX_SHOTS ? prev : [...prev, createBlankShot()]
    )
  }

  const startTimes = shots.map((_, index) =>
    shots
      .slice(0, index)
      .reduce((sum, earlier) => sum + earlier.durationSeconds, 0)
  )

  return (
    <div className="nodrag nopan flex h-full w-full flex-col gap-2.5">
      {hiddenStillCount > 0 && (
        <p className="shrink-0 text-xs text-muted-foreground" role="status">
          {duration}s fits {getMaxSlotCount(duration)} shots. The last{" "}
          {hiddenStillCount} still{hiddenStillCount === 1 ? "" : "s"} get no
          slot.
        </p>
      )}

      <div className="flex min-h-7 shrink-0 items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-foreground">Storyboard</h3>
        <div className="flex items-center gap-1.5">
          <Button
            disabled={
              shots.length >=
              Math.min(SHOT_LIST_MAX_SHOTS, getMaxSlotCount(duration))
            }
            onClick={addShot}
            size="sm"
            type="button"
            variant="raised"
          >
            <AddIcon aria-hidden="true" />
            <span>Add shot</span>
          </Button>
          <Button
            aria-busy={isDrafting || undefined}
            className={cn(
              isDrafting &&
                "generating-border bg-secondary text-foreground disabled:opacity-100"
            )}
            disabled={!canDraft}
            onClick={() => void draftShotList()}
            size="sm"
            type="button"
            variant={shots.length > 0 ? "secondary" : "default"}
          >
            {isDrafting ? (
              <>
                <Spinner label="Shot List Planner in progress" size="xs" />
                <span className="text-shimmer">Drafting…</span>
              </>
            ) : (
              <>
                <RegenerateIcon aria-hidden="true" />
                <span>
                  {shots.length > 0 ? "Redraft" : "Draft from stills"}
                </span>
              </>
            )}
          </Button>
        </div>
      </div>

      {shots.length > 0 && (
        <DurationBar duration={duration} shots={shots} total={total} />
      )}

      {error && <InputNode.Error>{error}</InputNode.Error>}

      {isDrafting && shots.length === 0 ? (
        <div
          aria-hidden="true"
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
        >
          {Array.from({ length: 3 }, (_, index) => (
            <div
              className="generating-border relative h-28 shrink-0 overflow-hidden rounded-field bg-secondary"
              key={index}
              style={{ "--shimmer-delay": `${index * -320}ms` }}
            >
              <div className="canvas-shimmer-sweep" />
            </div>
          ))}
        </div>
      ) : shots.length === 0 ? (
        <p className="flex min-h-0 flex-1 items-center justify-center rounded-field bg-secondary px-6 text-center text-xs leading-snug text-muted-foreground">
          {canDraft
            ? "Each selected still gets a shot, drafted for you in the background. Edited shots are never overwritten."
            : "Pick stills in 08 · Selects to draft a storyboard, or add shots by hand."}
        </p>
      ) : (
        <ol
          aria-label="Shot list"
          className="nowheel flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto"
        >
          {shots.map((shot, index) => {
            const start = startTimes[index]!
            return (
              <ShotRow
                disabled={false}
                end={start + shot.durationSeconds}
                frames={frames}
                index={index}
                isFirst={index === 0}
                isLast={index === shots.length - 1}
                isPending={isDrafting && shotNeedsDraft(shot, signature)}
                key={shot.id}
                onChange={patchShot}
                onMove={moveShot}
                onRemove={removeShot}
                shot={shot}
                start={start}
              />
            )
          })}
        </ol>
      )}
    </div>
  )
})
