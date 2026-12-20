import { openai } from "@ai-sdk/openai"
import {
  type FilePart,
  type ModelMessage,
  stepCountIs,
  type ToolChoice,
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

const MAX_DIAGNOSTIC_DETAIL_LENGTH = 240

function formatCompactError(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : ""
  const collapsed = raw.replace(/\s+/g, " ").trim()
  if (!collapsed) return ""
  return collapsed.length > MAX_DIAGNOSTIC_DETAIL_LENGTH
    ? `${collapsed.slice(0, MAX_DIAGNOSTIC_DETAIL_LENGTH - 1)}…`
    : collapsed
}

/**
 * Resolves a required tool choice when `tools` exposes only the single target
 * output tool, preventing models from replying with plain text instead of
 * invoking `toolName`.
 */
export function resolveRequiredToolChoice(
  tools: ToolSet,
  toolName: string
): ToolChoice<ToolSet> | undefined {
  const toolNames = Object.keys(tools)
  if (toolNames.length === 1 && Object.hasOwn(tools, toolName)) {
    return { toolName, type: "tool" }
  }
  return undefined
}

/** Minimal step shape inspected when formatting a missing-tool failure message. */
export interface DiagnosticAgentStep {
  content?: ReadonlyArray<{
    error?: unknown
    toolName?: string
    type: string
  }>
  finishReason?: string
  text?: string
}

/**
 * Formats an actionable error message when a single-pass tool agent finishes
 * without producing a result for `toolName`, surfacing the last tool error or
 * non-standard finish reason when available.
 */
export function formatMissingToolResultError(options: {
  agentLabel: string
  steps: readonly DiagnosticAgentStep[]
  toolName: string
}): { detail?: string; finishReason?: string; message: string } {
  const { agentLabel, steps, toolName } = options
  const lastStep = steps.at(-1)
  const finishReason = lastStep?.finishReason

  let lastToolError = ""
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const content = steps[i]?.content
    if (!content) continue
    for (let j = content.length - 1; j >= 0; j -= 1) {
      const part = content[j]
      if (part?.type === "tool-error") {
        const formatted = formatCompactError(part.error)
        if (formatted) {
          lastToolError = formatted
          break
        }
      }
    }
    if (lastToolError) break
  }

  let detail = lastToolError
  if (!detail) {
    if (finishReason === "length") {
      detail =
        "model output was truncated at the token limit; try requesting fewer items at once"
    } else if (finishReason === "content-filter") {
      detail = "blocked by the model's content filter"
    } else if (finishReason === "error") {
      detail = "model generation ended with an error"
    }
  }

  const base = `${agentLabel} agent completed without invoking ${toolName}`
  return {
    ...(detail ? { detail } : {}),
    ...(finishReason ? { finishReason } : {}),
    message: detail ? `${base} (${detail}).` : `${base}.`,
  }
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
    toolChoice: resolveRequiredToolChoice(tools, toolName),
    tools,
  })

  const result = await agent.generate({ abortSignal, messages })
  const extracted = extractToolResultFromSteps<TOutput>(result.steps, toolName)
  if (extracted === null) {
    const diagnostic = formatMissingToolResultError({
      agentLabel,
      steps: result.steps,
      toolName,
    })
    console.error(
      `[agent-runner] ${agentLabel} completed without invoking ${toolName}`,
      {
        detail: diagnostic.detail,
        finishReason: diagnostic.finishReason,
        stepCount: result.steps.length,
        textPreview: formatCompactError(result.text) || undefined,
      }
    )
    throw new Error(diagnostic.message)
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
