import { openai } from "@ai-sdk/openai"
import { generateText } from "ai"

import { toImageParts } from "../agent-runner"
import { AGENT_MODEL_ID } from "../constants"
import { resolveMediaToDataUri } from "../media-storage"
import { buildWorldCaptionPrompt } from "../prompts"

/** Options for {@link captionWorldStill}. */
export interface CaptionWorldStillOptions {
  abortSignal?: AbortSignal
  brief?: string
  sceneStillUrl: string
}

/**
 * Writes the finished-scene caption Chisel needs: a description of the place
 * the still shows, with any look change the brief asks for applied.
 */
export async function captionWorldStill(
  options: CaptionWorldStillOptions
): Promise<string> {
  const still = await resolveMediaToDataUri(options.sceneStillUrl)
  const { text } = await generateText({
    abortSignal: options.abortSignal,
    maxRetries: 0,
    messages: [
      {
        content: [
          ...toImageParts([still]),
          { text: buildWorldCaptionPrompt(options.brief), type: "text" },
        ],
        role: "user",
      },
    ],
    model: openai(AGENT_MODEL_ID),
  })
  const caption = text.trim()
  if (!caption) throw new Error("The caption came back empty.")
  return caption
}
