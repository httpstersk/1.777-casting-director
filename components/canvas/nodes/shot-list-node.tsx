"use client"

import { useAtom, useAtomValue } from "jotai"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ShotRow } from "@/components/canvas/nodes/shot-row"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  burstRunAtom,
  directorDurationAtom,
  directorFramesAtom,
  isStoryboardDisabledAtom,
  shotListAtom,
  shotListErrorAtom,
  shotListStatusAtom,
} from "@/lib/atoms"
import { AddIcon, RegenerateIcon } from "@/lib/icons"
import {
  DIRECTOR_MAX_DURATION_SECONDS,
  SHOT_LIST_MAX_SHOTS,
  SHOT_MIN_DURATION_SECONDS,
} from "@/lib/pipeline/constants"
import {
  getMaxSlotCount,
  getSlotSignature,
  getSlotUrls,
  shotNeedsDraft,
} from "@/lib/pipeline/shot-slots"
import type { ShotListItem } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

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
const ShotListEditor = memo(function ShotListEditor() {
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

/**
 * Step 09 · Storyboard inside `group-shotlist`. A written Director brief
 * replaces it: the editor gives way to a notice and the stored shots wait,
 * untouched, until the brief is cleared.
 */
export const ShotListNode = memo(function ShotListNode() {
  const isDisabled = useAtomValue(isStoryboardDisabledAtom)

  if (isDisabled) {
    return (
      <p
        className="nodrag nopan flex h-full w-full items-center justify-center rounded-field bg-secondary px-6 text-center text-xs leading-snug text-muted-foreground"
        role="status"
      >
        The Director brief is in use, so the storyboard is skipped. Your shots
        are kept and return when the brief is cleared.
      </p>
    )
  }

  return <ShotListEditor />
})
