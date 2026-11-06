import { openai } from "@ai-sdk/openai"
import { generateText, Output } from "ai"

import {
  AGENT_MODEL_ID,
  DIRECTOR_STORY_IDEA_COUNT,
  DIRECTOR_STORY_IDEA_GENRES,
  DIRECTOR_STORY_IDEA_MAX_LENGTH,
  type DirectorStoryIdeaGenre,
} from "./constants"
import { buildDirectorStoryIdeasSystemPrompt } from "./prompts"
import { directorStoryIdeasOutputSchema } from "./schemas"
import type { BurstId } from "./types"

/** Condensed burst coverage handed to the story-ideas drafter. */
export interface DirectorStoryIdeasBurst {
  /** Burst letter (`A` through `F`). */
  burstId: BurstId
  /** Camera grammar axis explored by the burst. */
  grammar: string
  /** Full Seedance prompt the burst was rendered from. */
  prompt: string
  /** Display title of the burst. */
  title: string
}

/** Options for {@link draftDirectorStoryIdeas}. */
export interface DraftDirectorStoryIdeasOptions {
  /** Optional abort signal to cancel the drafting call. */
  abortSignal?: AbortSignal
  /** Burst clips that finished rendering. */
  bursts: readonly DirectorStoryIdeasBurst[]
  /** Character labels in the cast, such as `Character 01`. */
  characterLabels: readonly string[]
  /** Labels of the props switched on for the scene. */
  propLabels?: readonly string[]
  /** The user's Step 04 scene description, if any. */
  sceneBrief?: string
}

/**
 * Cleans one model-written logline into plain text: strips markdown, a leading
 * genre label, and wrapping quotes, swaps em dashes for commas, keeps at most
 * two sentences, and clamps to the logline ceiling.
 */
function sanitizeIdea(raw: string): string {
  const cleaned = raw
    .replace(/[*_#>`]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["“”']+|["“”']+$/g, "")
    .replace(/^(?:comedy|drama|musical|crime|romance)\s*:\s*/i, "")
    .trim()

  const [first = "", second] = cleaned.split(/(?<=[.!?])\s+/)
  const twoSentences = second ? `${first} ${second}` : first
  if (twoSentences.length <= DIRECTOR_STORY_IDEA_MAX_LENGTH) return twoSentences
  if (first.length <= DIRECTOR_STORY_IDEA_MAX_LENGTH) return first

  return first
    .slice(0, DIRECTOR_STORY_IDEA_MAX_LENGTH)
    .replace(/\s+\S*$/, "")
    .trimEnd()
}

/** Card text for one genre: `Comedy: Character 01 hides the box.` */
function formatStoryIdea(
  genre: DirectorStoryIdeaGenre,
  logline: string
): string {
  const label = genre.charAt(0).toUpperCase() + genre.slice(1)
  return `${label}: ${logline}`
}

/**
 * Suggests one Simplified Technical English logline per genre for the Step 09
 * brief from the finished burst coverage and the optional scene description.
 * Uses one structured text generation, so it skips the skill and bash toolkit
 * that the full Epic Director run loads.
 *
 * @param options - Bursts, cast and prop labels, optional scene description, and abort signal.
 * @returns Exactly `DIRECTOR_STORY_IDEA_COUNT` loglines, one per genre, as `Genre: logline`.
 * @throws When the model returns fewer than that many usable, distinct loglines.
 */
export async function draftDirectorStoryIdeas(
  options: DraftDirectorStoryIdeasOptions
): Promise<string[]> {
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

  const { output } = await generateText({
    abortSignal,
    instructions: buildDirectorStoryIdeasSystemPrompt({
      genres: DIRECTOR_STORY_IDEA_GENRES,
      maxLength: DIRECTOR_STORY_IDEA_MAX_LENGTH,
    }),
    model: openai(AGENT_MODEL_ID),
    output: Output.object({
      name: "story_ideas",
      schema: directorStoryIdeasOutputSchema,
    }),
    prompt,
  })

  const seen = new Set<string>()
  const byGenre = new Map<DirectorStoryIdeaGenre, string>()
  for (const raw of output.ideas) {
    const logline = sanitizeIdea(raw.logline)
    const key = logline.toLowerCase()
    if (!logline || seen.has(key) || byGenre.has(raw.genre)) continue
    seen.add(key)
    byGenre.set(raw.genre, logline)
  }

  if (byGenre.size < DIRECTOR_STORY_IDEA_COUNT) {
    throw new Error("Epic Director returned too few distinct story ideas.")
  }
  return DIRECTOR_STORY_IDEA_GENRES.map((genre) => {
    const logline = byGenre.get(genre)
    if (!logline) {
      throw new Error("Epic Director returned too few distinct story ideas.")
    }
    return formatStoryIdea(genre, logline)
  })
}
