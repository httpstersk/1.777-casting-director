import type { ModelMessage, ToolLoopAgent } from "ai"

/** A single `{ type: "image" }` content part accepted by `ToolLoopAgent.generate`. */
export interface ImageContentPart {
  image: string
  type: "image"
}

/**
 * Extracts a typed tool output from completed `ToolLoopAgent` steps, scanning
 * from the most recent step backward.
 *
 * @param steps - Completed `ToolLoopAgent.generate` steps.
 * @param targetToolName - Name of the tool whose output should be extracted.
 * @returns The tool's output, or `null` if it was never called.
 */
export function extractToolResultFromSteps<TOutput>(
  steps: ReadonlyArray<{
    toolResults?: ReadonlyArray<{
      output?: unknown
      toolName: string
    }>
  }>,
  targetToolName: string
): TOutput | null {
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const step = steps[i]
    if (!step.toolResults) continue
    for (const toolResult of step.toolResults) {
      if (toolResult.toolName === targetToolName && toolResult.output) {
        return toolResult.output as TOutput
      }
    }
  }
  return null
}

/**
 * Minimal shape consumed by {@link generateWithForcedToolRetry}: any
 * `ToolLoopAgent` instance, regardless of its concrete tool set. `any` is
 * used deliberately here, since this helper only ever calls `.generate()`
 * and never touches the agent's tool-specific generics.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyToolLoopAgent = ToolLoopAgent<never, any>

/** Options for {@link generateWithForcedToolRetry}. */
export interface GenerateWithForcedToolRetryOptions {
  /** Optional abort signal passed to both generation attempts. */
  abortSignal?: AbortSignal
  /** Primary agent, given the full toolset (bash tools, skill, and the generation tool). */
  agent: AnyToolLoopAgent
  /** Human-readable agent name used in the final error message. */
  agentLabel: string
  /**
   * Builds a corrective agent scoped to only the generation tool, with
   * `toolChoice` forced, used when the primary agent completes without
   * calling it.
   */
  buildForcedAgent: () => AnyToolLoopAgent
  /** User messages sent to both generation attempts. */
  messages: ModelMessage[]
  /** Name of the tool the agent is required to call exactly once. */
  toolName: string
}

/**
 * Runs an agent and extracts its required tool's output, retrying once with
 * a corrective agent that forces the tool call if the first attempt
 * completed without invoking it.
 *
 * Centralizes the generate-then-extract-then-forced-retry sequence shared by
 * every pipeline agent (`runBurstShootingDirectorAgent`,
 * `runFrameSelectsAgent`, `runFaceVariationCastingAgent`).
 *
 * @param options - Primary agent, forced-retry agent factory, messages, and tool name.
 * @returns The required tool's output.
 * @throws When neither attempt invokes the required tool.
 */
export async function generateWithForcedToolRetry<TOutput>(
  options: GenerateWithForcedToolRetryOptions
): Promise<TOutput> {
  const { abortSignal, agent, agentLabel, buildForcedAgent, messages, toolName } =
    options

  const initialResult = await agent.generate({ abortSignal, messages })
  const extracted = extractToolResultFromSteps<TOutput>(
    initialResult.steps,
    toolName
  )
  if (extracted) return extracted

  const forcedAgent = buildForcedAgent()
  const retryResult = await forcedAgent.generate({ abortSignal, messages })
  const retryExtracted = extractToolResultFromSteps<TOutput>(
    retryResult.steps,
    toolName
  )
  if (!retryExtracted) {
    throw new Error(
      `${agentLabel} agent completed without invoking ${toolName}.`
    )
  }
  return retryExtracted
}

/**
 * Maps data URIs to `ToolLoopAgent` image content parts.
 *
 * @param dataUris - Ordered data URIs or remote image URLs.
 * @returns Ordered `{ type: "image" }` content parts.
 */
export function toImageParts(
  dataUris: readonly string[]
): ImageContentPart[] {
  return dataUris.map((image) => ({ image, type: "image" as const }))
}
