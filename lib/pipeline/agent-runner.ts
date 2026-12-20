import { openai } from "@ai-sdk/openai"
import {
  type FilePart,
  type ModelMessage,
  stepCountIs,
  ToolLoopAgent,
  type ToolSet,
} from "ai"

import { loadSkillInstructions } from "@/lib/skill-cache"

import {
  AGENT_MAX_STEPS,
  type AgentProviderId,
  resolveAgentModelId,
  resolveAgentProvider,
  type SkillNameValue,
} from "./constants"
import { runCodexToolAgent } from "./codex-adapter"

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
  const findResult = (step: (typeof steps)[number]) =>
    step.toolResults?.find(
      ({ toolName, output }) => toolName === targetToolName && output != null
    )

  const step = steps.findLast((step) => findResult(step) !== undefined)
  return step ? (findResult(step)?.output as TOutput) : null
}

/**
 * Stop condition for `ToolLoopAgent` that terminates the loop as soon as a
 * step produces a result for `targetToolName`, avoiding a trailing model call
 * whose text output would be discarded.
 *
 * @param targetToolName - Name of the tool whose output ends the agent run.
 * @returns A `stopWhen` predicate compatible with `ToolLoopAgent`.
 */
export function hasToolResult(targetToolName: string) {
  return ({
    steps,
  }: {
    steps: ReadonlyArray<{
      toolResults?: ReadonlyArray<{
        output?: unknown
        toolName: string
      }>
    }>
  }): boolean => extractToolResultFromSteps(steps, targetToolName) !== null
}

/**
 * Loads one or more static `.skills/<name>/SKILL.md` guides in parallel for
 * inline inclusion in an agent's system prompt.
 */
export function loadAgentSkills(
  ...skillNames: readonly SkillNameValue[]
): Promise<string> {
  return loadSkillInstructions(skillNames)
}

/** Options for {@link runToolAgent}. */
export interface RunToolAgentOptions {
  /** Optional abort signal forwarded to `ToolLoopAgent.generate`. */
  abortSignal?: AbortSignal
  /** Human-readable agent name used when the agent finishes without calling `toolName`. */
  agentLabel: string
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Complete system prompt passed to `ToolLoopAgent`. */
  instructions: string
  /** User messages sent to `ToolLoopAgent.generate`. */
  messages: ModelMessage[]
  /** Name of the required output tool whose result ends the agent run. */
  toolName: string
  /** Concrete toolset exposed to the agent. */
  tools: ToolSet
}

/**
 * Runs a single-pass `ToolLoopAgent` (`maxRetries: 0`) that stops as soon as
 * `toolName` produces a result (or `AGENT_MAX_STEPS` is reached), returning the
 * extracted tool output or throwing immediately if the tool was never completed.
 */
export async function runToolAgent<TOutput>(
  options: RunToolAgentOptions
): Promise<TOutput> {
  const {
    abortSignal,
    agentLabel,
    agentProvider,
    instructions,
    messages,
    toolName,
    tools,
  } = options

  if (resolveAgentProvider(agentProvider) === "codex") {
    return runCodexToolAgent<TOutput>({
      abortSignal,
      agentLabel,
      instructions,
      maxSteps: AGENT_MAX_STEPS,
      messages,
      toolName,
      tools,
    })
  }

  const agent = new ToolLoopAgent({
    instructions,
    maxRetries: 0,
    model: openai(resolveAgentModelId()),
    stopWhen: [stepCountIs(AGENT_MAX_STEPS), hasToolResult(toolName)],
    tools,
  })

  const result = await agent.generate({ abortSignal, messages })
  const extracted = extractToolResultFromSteps<TOutput>(result.steps, toolName)
  if (extracted === null) {
    throw new Error(
      `${agentLabel} agent completed without invoking ${toolName}.`
    )
  }
  return extracted
}

/**
 * Maps data URIs to `ToolLoopAgent` file content parts with an image media type.
 *
 * @param dataUris - Ordered data URIs or remote image URLs.
 * @returns Ordered `{ type: "file", mediaType: "image" }` content parts.
 */
export function toImageParts(dataUris: readonly string[]): FilePart[] {
  return dataUris.map((data) => ({
    data,
    mediaType: "image",
    type: "file" as const,
  }))
}
