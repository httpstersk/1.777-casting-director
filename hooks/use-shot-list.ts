"use client"

import { getDefaultStore, useSetAtom } from "jotai"
import { useCallback } from "react"

import { fetchShotList } from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  directorBriefAtom,
  directorDurationAtom,
  directorFramesAtom,
  shotListAtom,
  shotListErrorAtom,
  shotListStatusAtom,
} from "@/lib/atoms"
import { useAbortableRun, writeIfActiveThread } from "@/lib/runs"
import { getErrorMessage } from "@/lib/utils"

/**
 * Custom hook that has the Shot List Planner draft the Step 08 shots
 * (`POST /api/shot-list`) from the burst run's character sheets, the stills
 * selected in Step 07, the Director brief, and the Director duration.
 *
 * The draft replaces the list in `shotListAtom`, which the user then edits
 * freely. A failure is reported through `shotListStatusAtom` so the node can
 * offer a retry, and the list stays hand-editable either way.
 */
export function useShotList() {
  const draftRun = useAbortableRun()
  const setShotList = useSetAtom(shotListAtom)
  const setStatus = useSetAtom(shotListStatusAtom)
  const setShotListError = useSetAtom(shotListErrorAtom)

  async function draftShotList(): Promise<void> {
    const store = getDefaultStore()
    const characterSheets =
      store.get(burstRunAtom)?.inputs?.characterSheets ?? []
    const frames = store.get(directorFramesAtom)
    if (characterSheets.length === 0 || frames.length === 0) return

    const threadId = store.get(activeThreadIdAtom)
    const controller = draftRun.start()
    setStatus("drafting")
    setShotListError(null)

    try {
      const draft = await fetchShotList(
        {
          brief: store.get(directorBriefAtom).trim() || undefined,
          characterSheets: [...characterSheets],
          durationSeconds: store.get(directorDurationAtom),
          frames: [...frames],
        },
        controller.signal
      )
      if (controller.signal.aborted) return

      writeIfActiveThread(threadId, () => {
        setShotList(draft.shots)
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

  /** Aborts any in-flight draft without touching the stored list (thread switch or reset). */
  const cancelShotList = useCallback(() => {
    draftRun.reset()
    setStatus("idle")
    setShotListError(null)
  }, [draftRun, setShotListError, setStatus])

  return { cancelShotList, draftShotList }
}
