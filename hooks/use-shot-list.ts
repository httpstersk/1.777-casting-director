"use client"

import { getDefaultStore, useSetAtom } from "jotai"
import { useCallback, useRef } from "react"

import { fetchShotList } from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  directorDurationAtom,
  directorFramesAtom,
  isStoryboardDisabledAtom,
  shotListAtom,
  shotListErrorAtom,
  shotListStatusAtom,
} from "@/lib/atoms"
import { useAbortableRun, writeIfActiveThread } from "@/lib/runs"
import {
  getSlotSignature,
  getSlotUrls,
  reconcileShotSlots,
  shotNeedsDraft,
} from "@/lib/pipeline/shot-slots"
import { getErrorMessage } from "@/lib/utils"

/** Quiet period after the last selection change before the planner is called. */
const SYNC_DEBOUNCE_MS = 1500

/**
 * Custom hook that keeps the Step 09 storyboard in step with the stills
 * selected in Step 08.
 *
 * `syncShotList` fills one slot per selected still right away (blank
 * placeholders, no API call), then, after a quiet period, has the Shot List
 * Planner (`POST /api/shot-list`, slot mode) write action, dialogue, and
 * camera for every slot the user has not edited. Hand-edited shots are sent as
 * fixed context and never overwritten, and a slot the user types into while a
 * draft is in flight is skipped when the draft lands.
 *
 * A failure is reported through `shotListErrorAtom` and the list stays
 * hand-editable.
 */
export function useShotList() {
  const draftRun = useAbortableRun()
  const setShotList = useSetAtom(shotListAtom)
  const setStatus = useSetAtom(shotListStatusAtom)
  const setShotListError = useSetAtom(shotListErrorAtom)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current === null) return
    clearTimeout(timerRef.current)
    timerRef.current = null
  }, [])

  /** Drafts every slot that needs content, from the current store state. */
  async function draftSlots(force = false): Promise<void> {
    const store = getDefaultStore()
    if (store.get(isStoryboardDisabledAtom)) {
      setStatus("idle")
      return
    }
    const characterSheets =
      store.get(burstRunAtom)?.inputs?.characterSheets ?? []
    const frames = store.get(directorFramesAtom)
    if (characterSheets.length === 0 || frames.length === 0) {
      setStatus("idle")
      return
    }

    const duration = store.get(directorDurationAtom)
    const shots = store.get(shotListAtom)
    const urls = getSlotUrls(
      frames.map((frame) => frame.imageUrl),
      duration
    )
    const signature = getSlotSignature(urls)
    const slots = urls.flatMap((url) => {
      const frame = frames.find((item) => item.imageUrl === url)
      const shot = shots.find((item) => item.frameUrl === url)
      return frame && shot ? [{ frame, shot }] : []
    })
    const targets = slots
      .map(({ shot }) => shot)
      .filter((shot) => shotNeedsDraft(shot, signature, force))
    if (targets.length === 0) {
      setStatus("idle")
      return
    }

    const snapshot = new Map(
      targets.map((shot) => [
        shot.id,
        `${shot.action}\n${shot.dialogue}\n${shot.camera}`,
      ])
    )

    const threadId = store.get(activeThreadIdAtom)
    const controller = draftRun.start()
    setStatus("drafting")
    setShotListError(null)

    try {
      const draft = await fetchShotList(
        {
          characterSheets: [...characterSheets],
          durationSeconds: duration,
          frames: slots.map(({ frame }) => frame),
          slots: slots.map(({ shot }) => ({
            durationSeconds: shot.durationSeconds,
            locked:
              !snapshot.has(shot.id) && shot.action.trim()
                ? {
                    action: shot.action.trim(),
                    camera: shot.camera.trim(),
                    dialogue: shot.dialogue.trim(),
                  }
                : undefined,
          })),
        },
        controller.signal
      )
      if (controller.signal.aborted) return

      writeIfActiveThread(threadId, () => {
        if (store.get(isStoryboardDisabledAtom)) {
          setStatus("idle")
          return
        }
        const drafted = new Map(
          slots.flatMap(({ shot }, index) =>
            snapshot.has(shot.id) && draft.shots[index]
              ? [[shot.id, draft.shots[index]] as const]
              : []
          )
        )
        setShotList((prev) =>
          prev.map((shot) => {
            const next = drafted.get(shot.id)
            const before = snapshot.get(shot.id)
            if (!next || before === undefined) return shot
            // The user typed here while the draft was in flight.
            if (before !== `${shot.action}\n${shot.dialogue}\n${shot.camera}`)
              return shot
            return {
              ...shot,
              action: next.action,
              autoFor: signature,
              camera: next.camera,
              dialogue: next.dialogue,
            }
          })
        )
        setStatus("idle")
      })
    } catch (error) {
      if (controller.signal.aborted) return
      const message = getErrorMessage(error, "Shot list drafting failed.")
      writeIfActiveThread(threadId, () => {
        setShotListError(message)
        setStatus("error")
      })
    }
  }

  /**
   * Reconciles the slots with the current selection and duration now, then
   * drafts the stale ones: after the quiet period, or immediately with
   * `immediate` (the Redraft button).
   */
  function syncShotList(options: { immediate?: boolean } = {}): void {
    const store = getDefaultStore()
    clearTimer()
    if (store.get(isStoryboardDisabledAtom)) {
      draftRun.reset()
      setStatus("idle")
      return
    }

    const frameUrls = store.get(directorFramesAtom).map((f) => f.imageUrl)
    const duration = store.get(directorDurationAtom)
    store.set(
      shotListAtom,
      reconcileShotSlots(store.get(shotListAtom), frameUrls, duration)
    )

    if (options.immediate) {
      void draftSlots(true)
      return
    }

    // A pending change makes any in-flight draft stale.
    draftRun.reset()
    setStatus("idle")
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      void draftSlots()
    }, SYNC_DEBOUNCE_MS)
  }

  /** Aborts any in-flight or scheduled draft without touching the stored list (thread switch or reset). */
  const cancelShotList = useCallback(() => {
    clearTimer()
    draftRun.reset()
    setStatus("idle")
    setShotListError(null)
  }, [clearTimer, draftRun, setShotListError, setStatus])

  return { cancelShotList, syncShotList }
}
