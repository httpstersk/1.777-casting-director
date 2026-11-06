"use client"

import { useAtom, useAtomValue } from "jotai"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { LiveDot } from "@/components/ui/live-dot"
import { Textarea } from "@/components/ui/textarea"
import {
  burstRunAtom,
  directorDurationAtom,
  directorFramesAtom,
  shotListAtom,
  shotListErrorAtom,
  shotListStatusAtom,
} from "@/lib/atoms"
import {
  AddIcon,
  DeleteIcon,
  MoveDownIcon,
  MoveUpIcon,
  RegenerateIcon,
} from "@/lib/icons"
import {
  DIRECTOR_MAX_DURATION_SECONDS,
  SHOT_ACTION_MAX_LENGTH,
  SHOT_CAMERA_MAX_LENGTH,
  SHOT_DIALOGUE_MAX_LENGTH,
  SHOT_LIST_MAX_SHOTS,
  SHOT_MIN_DURATION_SECONDS,
} from "@/lib/pipeline/constants"
import type { ShotListItem } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Props for {@link ShotRow}. */
interface ShotRowProps {
  disabled: boolean
  index: number
  isFirst: boolean
  isLast: boolean
  onChange: (id: string, patch: Partial<Omit<ShotListItem, "id">>) => void
  onMove: (id: string, direction: -1 | 1) => void
  onRemove: (id: string) => void
  shot: ShotListItem
}

/** One editable shot: action, dialogue, camera/framing, and its duration. */
const ShotRow = memo(function ShotRow({
  disabled,
  index,
  isFirst,
  isLast,
  onChange,
  onMove,
  onRemove,
  shot,
}: ShotRowProps) {
  const label = `Shot ${index + 1}`

  function commitDuration(value: string) {
    const parsed = Number.parseInt(value, 10)
    const next = Number.isFinite(parsed) ? parsed : SHOT_MIN_DURATION_SECONDS
    onChange(shot.id, {
      durationSeconds: Math.min(
        DIRECTOR_MAX_DURATION_SECONDS,
        Math.max(SHOT_MIN_DURATION_SECONDS, next)
      ),
    })
  }

  return (
    <li className="space-y-1.5 rounded-field bg-secondary p-2.5">
      <div className="flex items-center gap-1.5">
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
          {index + 1}
        </span>
        <label className="sr-only" htmlFor={`shot-duration-${shot.id}`}>
          {label} duration in seconds
        </label>
        <Input
          className="h-7 w-14 px-2.5 text-center tabular-nums"
          defaultValue={shot.durationSeconds}
          disabled={disabled}
          id={`shot-duration-${shot.id}`}
          inputMode="numeric"
          key={shot.durationSeconds}
          onBlur={(event) => commitDuration(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              commitDuration(event.currentTarget.value)
            }
          }}
        />
        <span className="text-xs text-muted-foreground">s</span>
        <div className="ml-auto flex items-center gap-0.5">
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

      <Textarea
        aria-label={`${label} action`}
        className="nowheel h-14"
        disabled={disabled}
        maxLength={SHOT_ACTION_MAX_LENGTH}
        onChange={(event) => onChange(shot.id, { action: event.target.value })}
        placeholder="Action: who does what, and how the shot ends…"
        value={shot.action}
      />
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

/**
 * Step 08 · Shot list editor inside `group-shotlist`.
 * The Shot List Planner drafts 3 to 5 shots from the stills picked in
 * `07 · Selects`; each shot's action, dialogue, camera/framing, and duration
 * stays editable. The Director builds its multi-shot cut from this list.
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
  const sheetCount = burstRun?.inputs?.characterSheets.length ?? 0
  const canDraft = !isDrafting && frames.length > 0 && sheetCount > 0
  const total = shots.reduce((sum, shot) => sum + shot.durationSeconds, 0)
  const isOnTarget = total === duration

  function patchShot(id: string, patch: Partial<Omit<ShotListItem, "id">>) {
    setShots((prev) =>
      prev.map((shot) => (shot.id === id ? { ...shot, ...patch } : shot))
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

  return (
    <div className="nodrag nopan flex h-full w-full flex-col gap-2.5">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h3 className="text-xs font-medium text-foreground">Shots</h3>
          {shots.length > 0 && (
            <span
              className={cn(
                "text-xs tabular-nums",
                isOnTarget ? "text-muted-foreground" : "text-destructive"
              )}
              role={isOnTarget ? undefined : "status"}
            >
              {total}s / {duration}s
            </span>
          )}
        </div>
        <Button
          disabled={!canDraft}
          onClick={() => void draftShotList()}
          size="sm"
          type="button"
          variant={shots.length > 0 ? "secondary" : "default"}
        >
          {isDrafting ? (
            <>
              <span>Drafting…</span>
              <LiveDot label="Shot List Planner in progress" size="sm" />
            </>
          ) : (
            <>
              <RegenerateIcon aria-hidden="true" />
              <span>{shots.length > 0 ? "Redraft" : "Draft from selects"}</span>
            </>
          )}
        </Button>
      </div>

      {error && <InputNode.Error>{error}</InputNode.Error>}

      {isDrafting && shots.length === 0 ? (
        <div
          aria-hidden="true"
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
        >
          {Array.from({ length: 3 }, (_, index) => (
            <div
              className="h-32 shrink-0 rounded-field bg-secondary motion-safe:animate-pulse"
              key={index}
              style={{ animationDelay: `${index * 120}ms` }}
            />
          ))}
        </div>
      ) : shots.length === 0 ? (
        <p className="flex min-h-0 flex-1 items-center justify-center rounded-field bg-secondary px-6 text-center text-xs leading-snug text-muted-foreground">
          {canDraft
            ? "Draft a shot list from your selected stills, or add shots by hand. The Director cuts its multi-shot version from this list."
            : "Pick stills in 07 · Selects to draft a shot list, or add shots by hand."}
        </p>
      ) : (
        <ol
          aria-label="Shot list"
          className="nowheel flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto"
        >
          {shots.map((shot, index) => (
            <ShotRow
              disabled={isDrafting}
              index={index}
              isFirst={index === 0}
              isLast={index === shots.length - 1}
              key={shot.id}
              onChange={patchShot}
              onMove={moveShot}
              onRemove={removeShot}
              shot={shot}
            />
          ))}
        </ol>
      )}

      <Button
        disabled={isDrafting || shots.length >= SHOT_LIST_MAX_SHOTS}
        onClick={addShot}
        size="sm"
        type="button"
        variant="raised"
      >
        <AddIcon aria-hidden="true" />
        <span>Add shot</span>
      </Button>
    </div>
  )
})
