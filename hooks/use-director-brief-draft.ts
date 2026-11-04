"use client"

import { getDefaultStore, useSetAtom } from "jotai"
import { useCallback } from "react"

import { fetchDirectorBriefDraft } from "@/lib/api"
import {
  applyDirectorBriefDraftAtom,
  directorBriefAutoDraftAtom,
  directorRunAtom,
  isDirectorBriefDraftingAtom,
} from "@/lib/atoms"
import type { BurstVideoResultItem } from "@/lib/pipeline/types"
import { useAbortableRun, writeIfActiveThread } from "@/lib/runs"

/** Inputs handed over once a burst run has finished. */
export interface DraftBriefFromBurstsOptions {
  /** Burst clips that rendered successfully. */
  bursts: readonly Pick<
    BurstVideoResultItem,
    "burstId" | "grammar" | "prompt" | "title"
  >[]
  /** Character labels in the cast, such as `Character 01`. */
  characterLabels: readonly string[]
  /** Labels of the props switched on for the scene. */
  propLabels: readonly string[]
  /** Optional Step 04 scene description. */
  sceneBrief?: string
  /** Thread the burst run belongs to. */
  threadId: string
}

/**
 * Custom hook that has the Epic Director pre-write the Step 08 brief once the
 * Burst Shooting Director has finished (`POST /api/director-brief`).
 *
 * The draft only lands if the brief is empty or still holds the previous
 * auto-draft, so text the user typed is never overwritten. Drafting is
 * best-effort: a failure leaves the brief untouched, since the brief is optional.
 */
export function useDirectorBriefDraft() {
  const draftRun = useAbortableRun()
  const applyDraft = useSetAtom(applyDirectorBriefDraftAtom)
  const setAutoDraft = useSetAtom(directorBriefAutoDraftAtom)
  const setIsDrafting = useSetAtom(isDirectorBriefDraftingAtom)

  async function draftFromBursts(
    options: DraftBriefFromBurstsOptions
  ): Promise<void> {
    const { bursts, characterLabels, propLabels, sceneBrief, threadId } =
      options
    if (bursts.length === 0 || characterLabels.length === 0) return

    const controller = draftRun.start()
    setIsDrafting(true)

    let brief: string | null = null
    try {
      brief = await fetchDirectorBriefDraft(
        {
          bursts: bursts.map((burst) => ({
            burstId: burst.burstId,
            grammar: burst.grammar,
            prompt: burst.prompt,
            title: burst.title,
          })),
          characterLabels,
          propLabels,
          sceneBrief,
        },
        controller.signal
      )
    } catch (error) {
      if (controller.signal.aborted) return
      console.warn("Epic Director brief draft failed.", error)
    }

    if (controller.signal.aborted) return
    setIsDrafting(false)
    if (!brief) return

    const draft = brief
    writeIfActiveThread(threadId, () => {
      const directorStatus = getDefaultStore().get(directorRunAtom)?.status
      const isDirectorBusy =
        directorStatus === "waiting" ||
        directorStatus === "directing" ||
        directorStatus === "generating"
      if (isDirectorBusy) return
      applyDraft(draft)
    })
  }

  /** Aborts any in-flight draft but keeps the auto-draft marker, so a re-run can still replace an untouched draft. */
  const cancelDirectorBriefDraft = useCallback(() => {
    draftRun.reset()
    setIsDrafting(false)
  }, [draftRun, setIsDrafting])

  /** Aborts any in-flight draft and forgets the last auto-draft (thread switch or reset). */
  const resetDirectorBriefDraft = useCallback(() => {
    cancelDirectorBriefDraft()
    setAutoDraft(null)
  }, [cancelDirectorBriefDraft, setAutoDraft])

  return { cancelDirectorBriefDraft, draftFromBursts, resetDirectorBriefDraft }
}
