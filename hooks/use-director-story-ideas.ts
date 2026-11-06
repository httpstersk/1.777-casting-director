"use client"

import { getDefaultStore, useSetAtom } from "jotai"
import { useCallback } from "react"

import { fetchDirectorStoryIdeas } from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  directorStoryIdeasAtom,
  directorStoryIdeasStatusAtom,
} from "@/lib/atoms"
import type { BurstVideoResultItem } from "@/lib/pipeline/types"
import { useAbortableRun, writeIfActiveThread } from "@/lib/runs"

/** Inputs handed over once a burst run has finished. */
export interface DraftStoryIdeasFromBurstsOptions {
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
 * Rebuilds the drafting inputs from the active thread's finished burst run, so
 * loglines can be requested again (retry, new loglines, after a reload) without the
 * caller holding on to the original options.
 */
function readOptionsFromBurstRun(): DraftStoryIdeasFromBurstsOptions | null {
  const store = getDefaultStore()
  const burstRun = store.get(burstRunAtom)
  const inputs = burstRun?.inputs
  if (!burstRun || !inputs) return null

  return {
    bursts: burstRun.bursts.filter((burst) => burst.status === "ready"),
    characterLabels: inputs.characterSheets.map((sheet) => sheet.label),
    propLabels: (inputs.propSheets ?? []).map((prop) => prop.label),
    sceneBrief: inputs.sceneBrief,
    threadId: store.get(activeThreadIdAtom),
  }
}

/**
 * Custom hook that has the Epic Director suggest one Simplified Technical
 * English logline per genre for the Step 09 brief once the Burst Shooting
 * Director has finished (`POST /api/director-story-ideas`).
 *
 * Suggestions land in `directorStoryIdeasAtom` and never touch the brief the
 * user is writing. A failure is reported through `directorStoryIdeasStatusAtom`
 * so the node can offer a retry, since the brief itself stays optional.
 */
export function useDirectorStoryIdeas() {
  const draftRun = useAbortableRun()
  const setIdeas = useSetAtom(directorStoryIdeasAtom)
  const setStatus = useSetAtom(directorStoryIdeasStatusAtom)

  async function draftFromBursts(
    options: DraftStoryIdeasFromBurstsOptions
  ): Promise<void> {
    const { bursts, characterLabels, propLabels, sceneBrief, threadId } =
      options
    if (bursts.length === 0 || characterLabels.length === 0) return

    const controller = draftRun.start()
    setStatus("drafting")

    let ideas: string[] | null = null
    try {
      ideas = await fetchDirectorStoryIdeas(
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
      console.warn("Epic Director story ideas failed.", error)
    }

    if (controller.signal.aborted) return

    const suggested = ideas
    writeIfActiveThread(threadId, () => {
      if (suggested) setIdeas(suggested)
      setStatus(suggested ? "idle" : "error")
    })
  }

  /** Asks for a fresh set of loglines from the active thread's finished bursts. */
  function refreshStoryIdeas(): Promise<void> {
    const options = readOptionsFromBurstRun()
    return options ? draftFromBursts(options) : Promise.resolve()
  }

  /** Aborts any in-flight request and drops the loglines, which described footage that is about to change. */
  const clearStoryIdeas = useCallback(() => {
    draftRun.reset()
    setIdeas((prev) => (prev.length === 0 ? prev : []))
    setStatus("idle")
  }, [draftRun, setIdeas, setStatus])

  /** Aborts any in-flight request without touching stored loglines (thread switch or reset). */
  const cancelStoryIdeas = useCallback(() => {
    draftRun.reset()
    setStatus("idle")
  }, [draftRun, setStatus])

  return {
    cancelStoryIdeas,
    clearStoryIdeas,
    draftFromBursts,
    refreshStoryIdeas,
  }
}
