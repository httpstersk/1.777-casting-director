"use client"

import { useAtom, useAtomValue } from "jotai"
import { memo, useRef, useState } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { ShotCard } from "@/components/canvas/nodes/shot-card"
import {
  StoryboardDragOverlay,
  useStoryboardDnd,
} from "@/components/canvas/nodes/shot-list-dnd"
import { StepAction } from "@/components/canvas/step-action/step-action"
import {
  burstSheetCountAtom,
  directorDurationAtom,
  directorFramesAtom,
  isStoryboardDisabledAtom,
  shotListAtom,
  shotListErrorAtom,
  shotListStatusAtom,
} from "@/lib/atoms"
import { AddIcon, CheckIcon, RegenerateIcon } from "@/lib/icons"
import {
  SHOT_LIST_GRID_COLS,
  SHOT_LIST_MAX_SHOTS,
  SHOT_MIN_DURATION_SECONDS,
} from "@/lib/pipeline/constants"
import {
  getMaxSlotCount,
  getSlotSignature,
  getSlotUrls,
  moveShot as moveShotInList,
  reorderShots,
  shotNeedsDraft,
} from "@/lib/pipeline/shot-slots"
import type { ShotListItem } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Creates an empty shot, 3 seconds long, optionally bound to a still. */
function createBlankShot(frameUrl?: string): ShotListItem {
  return {
    action: "",
    camera: "",
    dialogue: "",
    durationSeconds: SHOT_MIN_DURATION_SECONDS,
    ...(frameUrl ? { frameUrl, isEdited: true } : {}),
    id: crypto.randomUUID(),
  }
}

/** Props for {@link DurationBar}. */
interface DurationBarProps {
  duration: number
  onSelectShot: (shotId: string) => void
  shots: readonly ShotListItem[]
  total: number
}

/** Segmented runtime bar: one segment per shot, sized by its duration; clicking one highlights that panel. */
function DurationBar({
  duration,
  onSelectShot,
  shots,
  total,
}: DurationBarProps) {
  const isOnTarget = total === duration

  return (
    <div className="shrink-0 space-y-1">
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-secondary">
        {shots.map((shot, index) => (
          <button
            aria-label={`Highlight shot ${index + 1}, ${shot.durationSeconds} seconds`}
            className={cn(
              "h-full min-w-1 cursor-pointer focus-ring transition-opacity hover:opacity-70",
              isOnTarget ? "bg-primary" : "bg-destructive",
              index % 2 === 1 && "opacity-60"
            )}
            key={shot.id}
            onClick={() => onSelectShot(shot.id)}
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
 * Step 10 · Industry-standard 4-column Storyboard grid inside `group-shotlist`.
 * Displays pinned stills from `09 · Selects` in a draggable filmstrip above a
 * widescreen grid of editable storyboard panels (up to 8 shots in 2 rows).
 * Supports pointer-capture drag-and-drop for reordering shots across rows and
 * columns and for dropping stills directly onto any panel.
 */
const ShotListEditor = memo(function ShotListEditor() {
  const { draftShotList } = useCanvasActions()

  const [shots, setShots] = useAtom(shotListAtom)
  const status = useAtomValue(shotListStatusAtom)
  const error = useAtomValue(shotListErrorAtom)
  const frames = useAtomValue(directorFramesAtom)
  const sheetCount = useAtomValue(burstSheetCountAtom)
  const duration = useAtomValue(directorDurationAtom)

  const boardRef = useRef<HTMLDivElement>(null)
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [highlightedShotId, setHighlightedShotId] = useState<string | null>(
    null
  )
  const [announcement, setAnnouncement] = useState("")

  const isDrafting = status === "drafting"
  const maxSlots = Math.min(SHOT_LIST_MAX_SHOTS, getMaxSlotCount(duration))
  const slotUrls = getSlotUrls(
    frames.map((frame) => frame.imageUrl),
    duration
  )
  const signature = getSlotSignature(slotUrls)
  const hiddenStillCount = frames.length - getMaxSlotCount(duration)
  const canDraft = !isDrafting && frames.length > 0 && sheetCount > 0
  const canAddShot = shots.length < maxSlots
  const total = shots.reduce((sum, shot) => sum + shot.durationSeconds, 0)
  const usedFrameUrls = new Set(
    shots.map((shot) => shot.frameUrl).filter(Boolean)
  )

  function announce(message: string) {
    setAnnouncement("")
    queueMicrotask(() => setAnnouncement(message))
  }

  function highlightShot(shotId: string) {
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
    setHighlightedShotId(shotId)
    document
      .getElementById(`shot-${shotId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    highlightTimerRef.current = setTimeout(() => {
      highlightTimerRef.current = null
      setHighlightedShotId(null)
    }, 1100)
  }

  function patchShot(id: string, patch: Partial<Omit<ShotListItem, "id">>) {
    setShots((prev) =>
      prev.map((shot) =>
        shot.id === id ? { ...shot, ...patch, isEdited: true } : shot
      )
    )
  }

  function moveShot(id: string, direction: -1 | 1) {
    setShots((prev) => {
      const fromIndex = prev.findIndex((shot) => shot.id === id)
      const next = moveShotInList(prev, id, direction)
      if (next !== prev && fromIndex >= 0) {
        announce(
          `Moved Shot ${fromIndex + 1} to position ${fromIndex + direction + 1}`
        )
      }
      return next
    })
  }

  function reorderShot(fromIndex: number, toIndex: number) {
    setShots((prev) => {
      const next = reorderShots(prev, fromIndex, toIndex)
      if (next !== prev) {
        announce(`Moved Shot ${fromIndex + 1} to position ${toIndex + 1}`)
      }
      return next
    })
  }

  function removeShot(id: string) {
    setShots((prev) => {
      const index = prev.findIndex((shot) => shot.id === id)
      if (index >= 0) announce(`Deleted Shot ${index + 1}`)
      return prev.filter((shot) => shot.id !== id)
    })
  }

  function addShot(frameUrl?: string) {
    setShots((prev) => {
      if (prev.length >= maxSlots) return prev
      return [...prev, createBlankShot(frameUrl)]
    })
  }

  const dnd = useStoryboardDnd({
    boardRef,
    onCancelAnnouncement: announce,
    onDropStillOnAdd: (frameUrl, stillIndex) => {
      if (!canAddShot) return
      addShot(frameUrl)
      announce(`Added new shot with Still ${stillIndex + 1}`)
    },
    onDropStillOnShot: (shotId, frameUrl, stillIndex) => {
      const shotIndex = shots.findIndex((shot) => shot.id === shotId)
      patchShot(shotId, { frameUrl })
      if (shotIndex >= 0) {
        announce(`Assigned Still ${stillIndex + 1} to Shot ${shotIndex + 1}`)
      }
    },
    onReorderShot: reorderShot,
  })

  const startTimes = shots.map((_, index) =>
    shots
      .slice(0, index)
      .reduce((sum, earlier) => sum + earlier.durationSeconds, 0)
  )

  // Show an inline "+ Add shot" tile whenever open space exists in the current row.
  const showInlineAddTile =
    shots.length > 0 && canAddShot && shots.length % SHOT_LIST_GRID_COLS !== 0
  const isDraggingStill = dnd.activeDrag?.payload.kind === "still"
  const isAddDropActive =
    isDraggingStill && dnd.stillDropTarget?.kind === "add"

  return (
    <div
      className="nodrag nopan flex h-full w-full flex-col gap-2.5"
      ref={boardRef}
    >
      <p aria-live="polite" className="sr-only" role="status">
        {announcement}
      </p>

      {/* Top bar: title, summary, and Add shot button */}
      <div className="flex min-h-7 shrink-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h3 className="text-xs font-medium text-foreground">Storyboard</h3>
          {hiddenStillCount > 0 ? (
            <p
              className="truncate text-xs text-muted-foreground"
              role="status"
            >
              {duration}s auto-slots {getMaxSlotCount(duration)} shots ·{" "}
              {hiddenStillCount} extra still
              {hiddenStillCount === 1 ? "" : "s"} can still be dragged onto any
              panel
            </p>
          ) : shots.length > 0 ? (
            <p className="truncate text-xs text-muted-foreground">
              Drag headers to reorder · drag stills onto panels
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <StepAction
            disabled={!canAddShot}
            icon={<AddIcon aria-hidden="true" />}
            onClick={() => addShot()}
            size="compact"
            variant="raised"
          >
            Add shot
          </StepAction>
        </div>
      </div>

      {/* Runtime proportion bar */}
      {shots.length > 0 && (
        <DurationBar
          duration={duration}
          onSelectShot={highlightShot}
          shots={shots}
          total={total}
        />
      )}

      {/* Draggable Pinned Stills filmstrip */}
      {frames.length > 0 && (
        <div
          aria-label="Pinned stills"
          className="flex shrink-0 items-center gap-2 rounded-field bg-secondary px-2 py-1.5"
          role="region"
        >
          <span className="shrink-0 text-xs font-medium text-muted-foreground">
            Stills
          </span>
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
            {frames.map((frame, frameIndex) => {
              const isUsed = usedFrameUrls.has(frame.imageUrl)
              const isOverCap = frameIndex >= getMaxSlotCount(duration)
              const isBeingDragged =
                dnd.activeDrag?.payload.kind === "still" &&
                dnd.activeDrag.payload.frameUrl === frame.imageUrl
              return (
                <div
                  aria-label={`Still ${frameIndex + 1}, ${frame.timestampSeconds.toFixed(1)}s. Drag onto a storyboard panel`}
                  className={cn(
                    "group/still relative aspect-video w-[72px] shrink-0 cursor-grab touch-none overflow-hidden rounded-inset bg-card [-webkit-user-select:none] select-none transition-opacity active:cursor-grabbing",
                    isBeingDragged && "opacity-35",
                    isOverCap && !isUsed && "opacity-65"
                  )}
                  key={frame.imageUrl}
                  onPointerDown={(event) =>
                    dnd.beginDrag(
                      event,
                      {
                        caption: frame.caption,
                        frameUrl: frame.imageUrl,
                        kind: "still",
                        stillIndex: frameIndex,
                        timestampSeconds: frame.timestampSeconds,
                      },
                      event.currentTarget
                    )
                  }
                  title={`Drag Still ${frameIndex + 1} (${frame.timestampSeconds.toFixed(1)}s) onto a panel`}
                  {...dnd.dragHandlers}
                >
                  <ProgressiveImage
                    alt={`Pinned still ${frameIndex + 1}: ${frame.caption}`}
                    height={90}
                    sizes="72px"
                    src={frame.imageUrl}
                    width={160}
                  />
                  <span className="pointer-events-none absolute top-1 left-1 inline-flex size-5 items-center justify-center rounded-full bg-primary text-xs leading-none font-medium text-primary-foreground tabular-nums">
                    {frameIndex + 1}
                  </span>
                  {isUsed && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-1 bottom-1 inline-flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground"
                    >
                      <CheckIcon className="size-2.5" />
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          <span className="canvas-detail shrink-0 text-xs text-muted-foreground tabular-nums">
            {frames.length} pinned
          </span>
        </div>
      )}

      {error && <InputNode.Error>{error}</InputNode.Error>}

      {/* Storyboard grid / skeletons / empty drop zone */}
      {isDrafting && shots.length === 0 ? (
        <div
          aria-hidden="true"
          className="grid min-h-0 flex-1 grid-cols-4 content-start gap-2.5 overflow-hidden"
        >
          {Array.from({ length: SHOT_LIST_GRID_COLS }, (_, index) => (
            <div
              className="generating-border relative h-[336px] overflow-hidden rounded-tile bg-secondary"
              key={index}
              style={{ "--shimmer-delay": `${index * -260}ms` }}
            >
              <div className="canvas-shimmer-sweep" />
            </div>
          ))}
        </div>
      ) : shots.length === 0 ? (
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-tile bg-secondary px-6 text-center transition-colors",
            isAddDropActive && "halo-selected bg-accent"
          )}
          data-storyboard-drop-add="true"
        >
          <p className="max-w-md text-xs leading-5 text-muted-foreground">
            {isAddDropActive
              ? "Drop still to create Shot 01"
              : canDraft
                ? "Each pinned still gets a storyboard panel, drafted automatically in the background. Drag stills down here or click Add shot to start by hand."
                : "Pin stills in 09—Selects to draft a storyboard grid, or click Add shot to build panels by hand."}
          </p>
        </div>
      ) : (
        <ol
          aria-label="Storyboard shots"
          className="nowheel -m-1.5 grid min-h-0 flex-1 grid-cols-4 content-start gap-2.5 overflow-y-auto p-1.5"
        >
          {shots.map((shot, index) => {
            const start = startTimes[index]!
            const isDraggingThis =
              dnd.activeDrag?.payload.kind === "shot" &&
              dnd.activeDrag.payload.shotId === shot.id
            const dropEdge =
              dnd.shotDropTarget?.hoverShotId === shot.id
                ? dnd.shotDropTarget.edge
                : null
            const isStillDropOver =
              isDraggingStill &&
              dnd.stillDropTarget?.kind === "shot" &&
              dnd.stillDropTarget.shotId === shot.id

            return (
              <ShotCard
                beginDrag={dnd.beginDrag}
                dragHandlers={dnd.dragHandlers}
                dropEdge={dropEdge}
                end={start + shot.durationSeconds}
                frames={frames}
                index={index}
                isDragging={isDraggingThis}
                isFirst={index === 0}
                isHighlighted={highlightedShotId === shot.id}
                isLast={index === shots.length - 1}
                isPending={isDrafting && shotNeedsDraft(shot, signature)}
                isStillDropOver={isStillDropOver}
                key={shot.id}
                onChange={patchShot}
                onMove={moveShot}
                onRemove={removeShot}
                shot={shot}
                start={start}
              />
            )
          })}

          {showInlineAddTile && (
            <li className="flex">
              <button
                aria-label="Add storyboard shot"
                className={cn(
                  "group/add flex min-h-[336px] w-full flex-1 flex-col items-center justify-center gap-2 rounded-tile bg-secondary/60 px-4 text-center focus-ring transition-colors hover:bg-secondary",
                  isAddDropActive && "halo-selected bg-accent"
                )}
                data-storyboard-drop-add="true"
                onClick={() => addShot()}
                type="button"
              >
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-card text-foreground transition-colors group-hover/add:bg-primary group-hover/add:text-primary-foreground">
                  <AddIcon aria-hidden="true" />
                </span>
                <span className="text-xs font-medium text-foreground">
                  {isAddDropActive ? "Drop to add shot" : "Add shot"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {isAddDropActive
                    ? "Creates a new panel with this still"
                    : "Click or drop a still here"}
                </span>
              </button>
            </li>
          )}
        </ol>
      )}

      <StepAction
        disabled={!canDraft}
        icon={<RegenerateIcon aria-hidden="true" />}
        isLoading={isDrafting}
        loadingLabel="Drafting…"
        onClick={() => void draftShotList()}
        variant={shots.length > 0 ? "secondary" : "default"}
      >
        {shots.length > 0 ? "Redraft" : "Draft from stills"}
      </StepAction>

      <StoryboardDragOverlay
        activeDrag={dnd.activeDrag}
        overlayRef={dnd.overlayRef}
      />
    </div>
  )
})

/**
 * Step 10 · Storyboard inside `group-shotlist`. A written Director brief
 * replaces it: the editor gives way to a notice and the stored shots wait,
 * untouched, until the brief is cleared.
 */
export const ShotListNode = memo(function ShotListNode() {
  const isDisabled = useAtomValue(isStoryboardDisabledAtom)

  if (isDisabled) {
    return (
      <p
        className="nodrag nopan flex h-full w-full items-center justify-center rounded-field bg-secondary px-6 text-center text-xs text-muted-foreground"
        role="status"
      >
        The Director brief is in use, so the storyboard is skipped. Your shots
        are kept and return when the brief is cleared.
      </p>
    )
  }

  return <ShotListEditor />
})
