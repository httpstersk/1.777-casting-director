import {
  DIRECTOR_MAX_DURATION_SECONDS,
  SHOT_LIST_MAX_SHOTS,
  SHOT_MIN_DURATION_SECONDS,
} from "@/lib/pipeline/constants"
import type { ShotListItem } from "@/lib/pipeline/types"

/** True when a written Director brief replaces the storyboard: the Director follows the brief and no shot list is drafted or sent. */
export function briefDisablesStoryboard(brief: string | undefined): boolean {
  return Boolean(brief?.trim())
}

/** Most storyboard slots a cut of `durationSeconds` can hold, given the minimum shot length. */
export function getMaxSlotCount(durationSeconds: number): number {
  return Math.min(
    SHOT_LIST_MAX_SHOTS,
    Math.floor(durationSeconds / SHOT_MIN_DURATION_SECONDS)
  )
}

/** The stills that get a storyboard slot: the first {@link getMaxSlotCount} of the selection. */
export function getSlotUrls(
  frameUrls: readonly string[],
  durationSeconds: number
): string[] {
  return frameUrls.slice(0, getMaxSlotCount(durationSeconds))
}

/** Identity of the stills a draft was written for. Any change to the slot stills makes earlier drafts stale. */
export function getSlotSignature(slotUrls: readonly string[]): string {
  return slotUrls.join("\n")
}

/** True when the planner should write this shot: it is untouched, or it is empty, and its draft is out of date. */
export function shotNeedsDraft(
  shot: ShotListItem,
  signature: string,
  force = false
): boolean {
  if (force && !shot.isEdited) return true
  if (shot.autoFor === signature) return false
  return !shot.isEdited || shot.action.trim() === ""
}

function createSlotShot(frameUrl: string): ShotListItem {
  return {
    action: "",
    camera: "",
    dialogue: "",
    durationSeconds: SHOT_MIN_DURATION_SECONDS,
    frameUrl,
    id: crypto.randomUUID(),
  }
}

/**
 * Brings a shot list in line with the selected stills without an API call:
 * every slot still gets a shot (a blank placeholder when new), shots whose
 * still was deselected are dropped unless the user edited them, hand-made
 * shots stay, and the unedited slot shots share whatever time the others
 * leave, never below the minimum shot length.
 *
 * Existing shots keep their order. A new shot goes right after the shot of
 * the nearest earlier selected still, or first.
 */
export function reconcileShotSlots(
  shots: readonly ShotListItem[],
  frameUrls: readonly string[],
  durationSeconds: number
): ShotListItem[] {
  const slotUrls = getSlotUrls(frameUrls, durationSeconds)
  const slotSet = new Set(slotUrls)

  const retained = shots.filter(
    (shot) => !shot.frameUrl || slotSet.has(shot.frameUrl) || shot.isEdited
  )
  const result = slotUrls.reduce((current, url, slotIndex) => {
    if (current.length >= SHOT_LIST_MAX_SHOTS) return current
    if (current.some((shot) => shot.frameUrl === url)) return current

    const predecessor = slotUrls
      .slice(0, slotIndex)
      .toReversed()
      .map((earlier) =>
        current.findLastIndex((shot) => shot.frameUrl === earlier)
      )
      .find((position) => position >= 0)
    return current.toSpliced((predecessor ?? -1) + 1, 0, createSlotShot(url))
  }, retained)

  const isFlexible = (shot: ShotListItem) =>
    !shot.isEdited && shot.frameUrl !== undefined && slotSet.has(shot.frameUrl)
  const flexible = result.filter(isFlexible)
  if (flexible.length === 0) return result

  const fixedTotal = result
    .filter((shot) => !isFlexible(shot))
    .reduce((sum, shot) => sum + shot.durationSeconds, 0)
  const pool = Math.max(
    flexible.length * SHOT_MIN_DURATION_SECONDS,
    durationSeconds - fixedTotal
  )
  const base = Math.floor(pool / flexible.length)
  const extra = pool - base * flexible.length

  const shares = new Map(
    flexible.map((shot, index) => [
      shot.id,
      Math.min(
        DIRECTOR_MAX_DURATION_SECONDS,
        base + (index >= flexible.length - extra ? 1 : 0)
      ),
    ])
  )

  return result.map((shot) => {
    const share = shares.get(shot.id)
    return share === undefined || share === shot.durationSeconds
      ? shot
      : { ...shot, durationSeconds: share }
  })
}

/**
 * Moves the shot at `fromIndex` to `toIndex`, returning a new array.
 * Returns the original array reference when indices are invalid or equal.
 */
export function reorderShots(
  shots: readonly ShotListItem[],
  fromIndex: number,
  toIndex: number
): ShotListItem[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= shots.length ||
    toIndex >= shots.length
  ) {
    return shots as ShotListItem[]
  }
  const next = [...shots]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved!)
  return next
}

/**
 * Shifts the shot with `id` by `delta` slots (e.g. `-1` earlier, `+1` later).
 * Returns the original array reference when the shot is missing or at a boundary.
 */
export function moveShot(
  shots: readonly ShotListItem[],
  id: string,
  delta: number
): ShotListItem[] {
  const fromIndex = shots.findIndex((shot) => shot.id === id)
  if (fromIndex < 0) return shots as ShotListItem[]
  const toIndex = fromIndex + delta
  if (toIndex < 0 || toIndex >= shots.length) return shots as ShotListItem[]
  return reorderShots(shots, fromIndex, toIndex)
}

/**
 * Resolves the final array index when dragging a shot from `fromIndex` onto
 * the `"before"` or `"after"` half of `hoverIndex`. Returns `null` when the
 * drop would leave the shot in its current slot (no-op).
 */
export function resolveShotDropIndex(
  fromIndex: number,
  hoverIndex: number,
  edge: "before" | "after"
): number | null {
  if (fromIndex === hoverIndex) return null
  const insertionSlot = edge === "before" ? hoverIndex : hoverIndex + 1
  const finalIndex =
    fromIndex < insertionSlot ? insertionSlot - 1 : insertionSlot
  return finalIndex === fromIndex ? null : finalIndex
}
