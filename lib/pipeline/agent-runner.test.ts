import { describe, expect, test } from "bun:test"

import { tool } from "ai"
import { z } from "zod"

import {
  formatMissingToolResultError,
  resolveRequiredToolChoice,
} from "./agent-runner"
import { BURST_PROMPT_MAX_LENGTH } from "./constants"
import { createGenerateBurstVideosInputSchema } from "./schemas"

describe("agent-runner helpers", () => {
  test("resolveRequiredToolChoice forces the target tool when it is the only registered tool", () => {
    const generateBurstVideos = tool({
      description: "Generate bursts",
      execute: async () => ({ bursts: [] }),
      inputSchema: z.object({}),
    })

    expect(
      resolveRequiredToolChoice({ generateBurstVideos }, "generateBurstVideos")
    ).toEqual({
      toolName: "generateBurstVideos",
      type: "tool",
    })

    expect(
      resolveRequiredToolChoice(
        {
          generateBurstVideos,
          skill: tool({
            description: "Load skill",
            execute: async () => "ok",
            inputSchema: z.object({}),
          }),
        },
        "generateBurstVideos"
      )
    ).toBeUndefined()

    expect(
      resolveRequiredToolChoice({ generateBurstVideos }, "otherTool")
    ).toBeUndefined()
  })

  test("formatMissingToolResultError surfaces tool validation errors and finish reasons", () => {
    const validationFailure = formatMissingToolResultError({
      agentLabel: "Burst Shooting Director",
      steps: [
        {
          content: [
            {
              error: new Error(
                "Invalid input: bursts.0.prompt must be <= 8000 characters"
              ),
              toolName: "generateBurstVideos",
              type: "tool-error",
            },
          ],
          finishReason: "stop",
        },
      ],
      toolName: "generateBurstVideos",
    })
    expect(validationFailure.message).toContain(
      "Burst Shooting Director agent completed without invoking generateBurstVideos"
    )
    expect(validationFailure.message).toContain(
      "bursts.0.prompt must be <= 8000 characters"
    )

    const truncated = formatMissingToolResultError({
      agentLabel: "Burst Shooting Director",
      steps: [{ finishReason: "length" }],
      toolName: "generateBurstVideos",
    })
    expect(truncated.message).toContain("truncated at the token limit")

    const filtered = formatMissingToolResultError({
      agentLabel: "Burst Shooting Director",
      steps: [{ finishReason: "content-filter" }],
      toolName: "generateBurstVideos",
    })
    expect(filtered.message).toContain("content filter")

    const plain = formatMissingToolResultError({
      agentLabel: "Burst Shooting Director",
      steps: [{ finishReason: "stop" }],
      toolName: "generateBurstVideos",
    })
    expect(plain.message).toBe(
      "Burst Shooting Director agent completed without invoking generateBurstVideos."
    )
  })

  test("createGenerateBurstVideosInputSchema accepts rich prompts above 4,000 chars up to BURST_PROMPT_MAX_LENGTH", () => {
    const schema = createGenerateBurstVideosInputSchema(["E"])
    const longPrompt = "A".repeat(5_200)
    expect(longPrompt.length).toBeLessThanOrEqual(BURST_PROMPT_MAX_LENGTH)

    const parsed = schema.safeParse({
      bursts: [
        {
          burstId: "E",
          grammar: "Framing",
          prompt: longPrompt,
          title: "Burst E — Framing",
        },
      ],
    })
    expect(parsed.success).toBe(true)
  })
})
