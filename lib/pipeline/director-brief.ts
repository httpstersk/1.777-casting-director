import { openai } from "@ai-sdk/openai"
import { generateText } from "ai"

import { AGENT_MODEL_ID, DIRECTOR_BRIEF_MAX_LENGTH } from "./constants"
import { buildDirectorBriefDraftSystemPrompt } from "./prompts"
import type { BurstId } from "./types"

/** Condensed burst coverage handed to the brief drafter. */
export interface DirectorBriefDraftBurst {
  /** Burst letter (`A` through `F`). */
  burstId: BurstId
  /** Camera grammar axis explored by the burst. */
  grammar: string
  /** Full Seedance prompt the burst was rendered from. */
  prompt: string
  /** Display title of the burst. */
  title: string
}

/** Options for {@link draftDirectorBrief}. */
export interface DraftDirectorBriefOptions {
  /** Optional abort signal to cancel the drafting call. */
  abortSignal?: AbortSignal
  /** Burst clips that finished rendering. */
  bursts: readonly DirectorBriefDraftBurst[]
  /** Character labels in the cast, such as `Character 01`. */
  characterLabels: readonly string[]
  /** Labels of the props switched on for the scene. */
  propLabels?: readonly string[]
  /** The user's Step 04 scene description, if any. */
  sceneBrief?: string
}

/**
 * Cleans model output into a plain-text brief: strips markdown and wrapping
 * quotes, swaps em dashes for commas, and clamps to the brief ceiling.
 */
function sanitizeBrief(raw: string): string {
  const cleaned = raw
    .replace(/[*_#>`]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["“”']+|["“”']+$/g, "")
    .trim()

  if (cleaned.length <= DIRECTOR_BRIEF_MAX_LENGTH) return cleaned

  const clipped = cleaned.slice(0, DIRECTOR_BRIEF_MAX_LENGTH)
  const lastSentenceEnd = clipped.lastIndexOf(".")
  return lastSentenceEnd > DIRECTOR_BRIEF_MAX_LENGTH * 0.5
    ? clipped.slice(0, lastSentenceEnd + 1)
    : clipped.trimEnd()
}

/**
 * Drafts the Step 08 Epic Director brief from the finished burst coverage and
 * the optional scene description. Uses one text-only generation, so it skips
 * the skill and bash toolkit that the full Epic Director run loads.
 *
 * @param options - Bursts, cast and prop labels, optional scene description, and abort signal.
 * @returns A plain-text brief no longer than `DIRECTOR_BRIEF_MAX_LENGTH`.
 * @throws When the model returns no usable text.
 */
export async function draftDirectorBrief(
  options: DraftDirectorBriefOptions
): Promise<string> {
  const {
    abortSignal,
    bursts,
    characterLabels,
    propLabels = [],
    sceneBrief,
  } = options

  const burstBlocks = bursts
    .map(
      (burst) =>
        `Burst ${burst.burstId} (${burst.title}, ${burst.grammar}):\n${burst.prompt}`
    )
    .join("\n\n")

  const prompt = [
    `Cast: ${characterLabels.join(", ")}.`,
    propLabels.length > 0 ? `Props: ${propLabels.join(", ")}.` : null,
    sceneBrief?.trim()
      ? `Scene description: ${sceneBrief.trim()}`
      : "Scene description: none given.",
    `Burst prompts:\n\n${burstBlocks}`,
  ]
    .filter((part): part is string => part !== null)
    .join("\n")

  const { text } = await generateText({
    abortSignal,
    instructions: buildDirectorBriefDraftSystemPrompt({
      maxLength: DIRECTOR_BRIEF_MAX_LENGTH,
    }),
    model: openai(AGENT_MODEL_ID),
    prompt,
  })

  const brief = sanitizeBrief(text)
  if (!brief) throw new Error("Epic Director returned an empty brief.")
  return brief
}
