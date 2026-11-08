import { openai } from "@ai-sdk/openai"
import {
  type FilePart,
  type ModelMessage,
  stepCountIs,
  ToolLoopAgent,
  type ToolSet,
} from "ai"

import { createSkillBashToolkit, type SkillBashTools } from "@/lib/skill-bash"
import { getSkillTool, type SkillTool } from "@/lib/skill-cache"

import { AGENT_MAX_STEPS, AGENT_MODEL_ID } from "./constants"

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
      if (
        toolResult.toolName === targetToolName &&
        toolResult.output !== undefined &&
        toolResult.output !== null
      ) {
        return toolResult.output as TOutput
      }
    }
  }
  return null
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

/** Skill instructions and sandboxed tools returned by {@link loadAgentSkillToolkit}. */
export interface AgentSkillToolkit {
  /** Skill-index instructions appended to the agent's system prompt. */
  instructions: string
  /** Combined `bash`, `readFile`, `writeFile`, and `skill` tools for the sandbox. */
  tools: SkillBashTools & { skill: SkillTool }
}

/**
 * Loads the cached `.skills/` index and mounts a fresh in-memory `just-bash`
 * sandbox toolkit (`bash`, `readFile`, `writeFile`, and `skill`).
 */
export async function loadAgentSkillToolkit(): Promise<AgentSkillToolkit> {
  const { files, instructions, skill } = await getSkillTool()
  const { tools: bashTools } = await createSkillBashToolkit({
    extraInstructions: instructions,
    files,
  })
  return {
    instructions,
    tools: { ...bashTools, skill },
  }
}

/** Options for {@link runToolAgent}. */
export interface RunToolAgentOptions {
  /** Optional abort signal forwarded to `ToolLoopAgent.generate`. */
  abortSignal?: AbortSignal
  /** Human-readable agent name used when the agent finishes without calling `toolName`. */
  agentLabel: string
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
  const { abortSignal, agentLabel, instructions, messages, toolName, tools } =
    options

  const agent = new ToolLoopAgent({
    instructions,
    maxRetries: 0,
    model: openai(AGENT_MODEL_ID),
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
