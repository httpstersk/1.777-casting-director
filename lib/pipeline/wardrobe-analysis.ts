import { openai } from "@ai-sdk/openai"
import { generateText } from "ai"

import { toImageParts } from "./agent-runner"
import { runCodexVisionText } from "./codex-adapter"
import {
  type AgentProviderId,
  resolveAgentModelId,
  resolveAgentProvider,
  WARDROBE_NOTES_MAX_LENGTH,
} from "./constants"
import { resolveMediaToDataUri } from "./media-storage"
import { buildWardrobeAnalysisSystemPrompt } from "./prompts"

/** Options for {@link analyzeWardrobeImages}. */
export interface AnalyzeWardrobeImagesOptions {
  /** Optional abort signal to cancel the vision request. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Ordered wardrobe reference image data URIs or local `/generated/...` URLs. */
  wardrobeImages: readonly string[]
}

/**
 * Normalizes a vision model's raw wardrobe description into a single clean
 * line that fits inside {@link WARDROBE_NOTES_MAX_LENGTH}.
 */
export function sanitizeWardrobeDescription(raw: string): string {
  const collapsed = raw
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:wardrobe|outfit)\s*:\s*/i, "")
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim()

  if (collapsed.length <= WARDROBE_NOTES_MAX_LENGTH) {
    return collapsed
  }

  const sliced = collapsed.slice(0, WARDROBE_NOTES_MAX_LENGTH)
  const lastSpace = sliced.lastIndexOf(" ")
  const boundary =
    lastSpace >= Math.floor(WARDROBE_NOTES_MAX_LENGTH * 0.7)
      ? sliced.slice(0, lastSpace)
      : sliced
  return boundary.replace(/[,;:\-\s]+$/, "").trim()
}

/**
 * Reads one or more uploaded wardrobe reference images with the studio's
 * vision model and returns a concise single-line outfit description suitable
 * for prefilling the Step 01 wardrobe input.
 */
export async function analyzeWardrobeImages(
  options: AnalyzeWardrobeImagesOptions
): Promise<string> {
  const { abortSignal, agentProvider, wardrobeImages } = options
  if (wardrobeImages.length === 0) {
    throw new Error("At least one wardrobe image is required for analysis.")
  }

  const resolvedDataUris = await Promise.all(
    wardrobeImages.map((image) => resolveMediaToDataUri(image))
  )

  const promptText =
    resolvedDataUris.length === 1
      ? "Describe the clothing and wardrobe shown in this reference image."
      : `Describe the complete outfit combining the clothing shown across these ${resolvedDataUris.length} wardrobe reference images.`
  const systemPrompt = buildWardrobeAnalysisSystemPrompt(
    resolvedDataUris.length
  )

  const rawText =
    resolveAgentProvider(agentProvider) === "codex"
      ? await runCodexVisionText({
          abortSignal,
          imageDataUris: resolvedDataUris,
          prompt: promptText,
          system: systemPrompt,
        })
      : (
          await generateText({
            abortSignal,
            maxRetries: 0,
            messages: [
              {
                content: [
                  ...toImageParts(resolvedDataUris),
                  {
                    text: promptText,
                    type: "text" as const,
                  },
                ],
                role: "user",
              },
            ],
            model: openai(resolveAgentModelId()),
            system: systemPrompt,
          })
        ).text

  const description = sanitizeWardrobeDescription(rawText)
  if (!description) {
    throw new Error("Wardrobe analysis returned an empty description.")
  }

  return description
}
