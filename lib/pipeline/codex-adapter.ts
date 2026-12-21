import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { asSchema, type ModelMessage, type ToolSet } from "ai"

import {
  AGENT_MAX_STEPS,
  DIRECTOR_CHAT_MAX_STEPS,
  resolveCodexModelId,
  resolveCodexReasoningEffort,
} from "./constants"
import {
  type CodexAppServerClient,
  type CodexDynamicToolCallControls,
  type CodexDynamicToolCallParams,
  type CodexDynamicToolCallResponse,
  type CodexDynamicToolSpec,
  CodexProviderError,
  type CodexUserInput,
  getCodexAppServerClient,
} from "./codex-app-server"

const MAX_CODEX_FAILURE_DETAIL_LENGTH = 240

function buildCodexToolGuardrail(
  dynamicTools: readonly CodexDynamicToolSpec[],
  requiredToolName?: string
): string {
  const toolNames = dynamicTools.map((toolSpec) => toolSpec.name)
  const toolList =
    toolNames.length > 0
      ? toolNames.map((name) => `\`${name}\``).join(", ")
      : "none"
  const hasSkillTool = toolNames.includes("skill")

  if (requiredToolName) {
    const skillNote = hasSkillTool
      ? ""
      : " All required skill instructions are already included in the system instructions; do not attempt to load external skill files or call an unavailable `skill` tool."
    return `Runtime rules: Use ONLY the declared dynamic tools registered for this session (${toolList}).${skillNote} Never invoke shell commands, workspace search, or local file editing tools. You MUST call \`${requiredToolName}\` directly to complete this request.`
  }

  return `Runtime rules: Use ONLY the declared dynamic tools registered for this session (${toolList}). Never invoke shell commands, workspace search, or local file editing tools.`
}

function compactFailureText(raw: string): string {
  const collapsed = raw.replace(/\s+/g, " ").trim()
  if (!collapsed) return ""
  return collapsed.length > MAX_CODEX_FAILURE_DETAIL_LENGTH
    ? `${collapsed.slice(0, MAX_CODEX_FAILURE_DETAIL_LENGTH - 1)}…`
    : collapsed
}

const CODEX_VISION_ONLY_GUARDRAIL =
  "Runtime rules: No tools are needed for this task. Inspect the attached images and reply directly with plain text only."

/** Virtual sandbox tools omitted from Codex `dynamicTools` to avoid colliding with built-in workspace tools. */
const SKIPPED_SANDBOX_TOOL_NAMES = new Set(["bash", "readFile", "writeFile"])

const MIME_TO_EXTENSION: Readonly<Record<string, string>> = {
  "image/gif": "gif",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
}

interface StagedTurnInput {
  cleanup: () => Promise<void>
  input: CodexUserInput[]
}

/**
 * Decodes a base64 `data:` URI into raw bytes and a safe file extension.
 * Returns `null` when `value` is not a base64 data URI.
 */
function decodeBase64DataUri(
  value: string
): { bytes: Buffer; extension: string } | null {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/i.exec(value)
  if (!match) return null
  const mime = match[1]!.trim().toLowerCase()
  const extension = MIME_TO_EXTENSION[mime] ?? "png"
  const bytes = Buffer.from(match[2]!, "base64")
  return { bytes, extension }
}

function extensionForMediaType(mediaType?: string): string {
  if (!mediaType) return "png"
  return MIME_TO_EXTENSION[mediaType.trim().toLowerCase()] ?? "png"
}

function toBuffer(data: unknown): Buffer | null {
  if (Buffer.isBuffer(data)) return data
  if (data instanceof Uint8Array) return Buffer.from(data)
  if (data instanceof ArrayBuffer) return Buffer.from(data)
  return null
}

/**
 * Stages image parts to a temporary `0700` directory as `localImage` inputs and
 * preserves exact text/image ordering for `turn/start`. Always call `cleanup()`
 * in a `finally` block.
 */
export async function stageImagesAndTextForCodex(
  parts: ReadonlyArray<
    | { data: unknown; mediaType?: string; type: "image" }
    | { text: string; type: "text" }
  >
): Promise<StagedTurnInput> {
  const hasLocalImages = parts.some((part) => part.type === "image")
  const tempDir = hasLocalImages
    ? await fs.mkdtemp(path.join(os.tmpdir(), "cd-codex-turn-"))
    : null

  if (tempDir) {
    await fs.chmod(tempDir, 0o700).catch(() => undefined)
  }

  const cleanup = async () => {
    if (!tempDir) return
    await fs
      .rm(tempDir, { force: true, recursive: true })
      .catch(() => undefined)
  }

  try {
    const input: CodexUserInput[] = []
    const pendingWrites: Promise<void>[] = []
    let imageIndex = 0

    for (const part of parts) {
      if (part.type === "text") {
        if (part.text) {
          input.push({ text: part.text, text_elements: [], type: "text" })
        }
        continue
      }

      if (part.data instanceof URL) {
        input.push({ type: "image", url: part.data.toString() })
        continue
      }

      if (typeof part.data === "string") {
        const decoded = decodeBase64DataUri(part.data)
        if (decoded && tempDir) {
          imageIndex += 1
          const filePath = path.join(
            tempDir,
            `img-${String(imageIndex).padStart(2, "0")}.${decoded.extension}`
          )
          pendingWrites.push(
            fs.writeFile(filePath, decoded.bytes, { mode: 0o600 })
          )
          input.push({ path: filePath, type: "localImage" })
          continue
        }
        if (/^https?:\/\//i.test(part.data)) {
          input.push({ type: "image", url: part.data })
          continue
        }
      }

      const rawBytes = toBuffer(part.data)
      if (rawBytes && tempDir) {
        imageIndex += 1
        const ext = extensionForMediaType(part.mediaType)
        const filePath = path.join(
          tempDir,
          `img-${String(imageIndex).padStart(2, "0")}.${ext}`
        )
        pendingWrites.push(fs.writeFile(filePath, rawBytes, { mode: 0o600 }))
        input.push({ path: filePath, type: "localImage" })
      }
    }

    if (pendingWrites.length > 0) {
      await Promise.all(pendingWrites)
    }

    return { cleanup, input }
  } catch (error) {
    await cleanup()
    throw error
  }
}

type FlattenedContentPart =
  | { data: unknown; mediaType?: string; type: "image" }
  | { text: string; type: "text" }

function extractMessageParts(message: ModelMessage): FlattenedContentPart[] {
  if (typeof message.content === "string") {
    return message.content ? [{ text: message.content, type: "text" }] : []
  }

  if (!Array.isArray(message.content)) {
    return []
  }

  const extracted: FlattenedContentPart[] = []
  for (const part of message.content) {
    if (!part || typeof part !== "object") continue
    if (part.type === "text" && typeof part.text === "string") {
      extracted.push({ text: part.text, type: "text" })
    } else if (part.type === "file" && "data" in part) {
      const mediaType =
        "mediaType" in part && typeof part.mediaType === "string"
          ? part.mediaType
          : undefined
      if (!mediaType || mediaType.startsWith("image")) {
        extracted.push({ data: part.data, mediaType, type: "image" })
      }
    } else if (part.type === "image" && "image" in part) {
      const mediaType =
        "mediaType" in part && typeof part.mediaType === "string"
          ? part.mediaType
          : undefined
      extracted.push({ data: part.image, mediaType, type: "image" })
    }
  }
  return extracted
}

/**
 * Flattens one or more AI SDK `ModelMessage` entries into ordered image/text
 * parts for a stateless ephemeral Codex turn. Single-user-message calls keep
 * interleaved text and image positions intact (required by Frame Selects);
 * multi-turn chats place all reference images first, followed by a clean
 * transcript of prior turns and the latest user message.
 */
function flattenMessagesForCodex(
  messages: readonly ModelMessage[]
): FlattenedContentPart[] {
  if (messages.length === 1 && messages[0]?.role === "user") {
    return extractMessageParts(messages[0])
  }

  const imageParts: FlattenedContentPart[] = []
  const transcriptLines: string[] = []
  let latestUserText = ""

  messages.forEach((message, index) => {
    const parts = extractMessageParts(message)
    const texts: string[] = []
    for (const part of parts) {
      if (part.type === "image") {
        imageParts.push(part)
      } else if (part.text.trim()) {
        texts.push(part.text)
      }
    }

    const joined = texts.join("\n").trim()
    if (!joined) return

    const isLastUser = index === messages.length - 1 && message.role === "user"
    if (isLastUser) {
      latestUserText = joined
      return
    }

    const speaker =
      message.role === "assistant"
        ? "Assistant"
        : message.role === "user"
          ? "User"
          : "System"
    transcriptLines.push(`${speaker}:\n${joined}`)
  })

  const promptSections: string[] = []
  if (transcriptLines.length > 0) {
    promptSections.push(
      `CONVERSATION SO FAR:\n\n${transcriptLines.join("\n\n---\n\n")}`
    )
  }
  if (latestUserText) {
    promptSections.push(
      transcriptLines.length > 0
        ? `LATEST USER MESSAGE:\n${latestUserText}`
        : latestUserText
    )
  }

  const combinedText = promptSections.join("\n\n===\n\n")
  return [
    ...imageParts,
    ...(combinedText ? [{ text: combinedText, type: "text" as const }] : []),
  ]
}

interface ExecutableToolEntry {
  execute: (
    input: unknown,
    options: {
      abortSignal?: AbortSignal
      messages: ModelMessage[]
      toolCallId: string
    }
  ) => Promise<unknown> | unknown
  inputSchema: unknown
  name: string
}

async function prepareCodexDynamicTools(
  tools: ToolSet,
  options?: { allowSandboxTools?: boolean }
): Promise<{
  dynamicTools: CodexDynamicToolSpec[]
  executors: Map<string, ExecutableToolEntry>
}> {
  const dynamicTools: CodexDynamicToolSpec[] = []
  const executors = new Map<string, ExecutableToolEntry>()

  for (const [name, toolDef] of Object.entries(tools)) {
    if (!toolDef) continue
    if (!options?.allowSandboxTools && SKIPPED_SANDBOX_TOOL_NAMES.has(name)) {
      continue
    }
    if (typeof toolDef.execute !== "function") continue

    const schema = asSchema(
      toolDef.inputSchema as Parameters<typeof asSchema>[0]
    )
    const jsonSchema = await schema.jsonSchema
    dynamicTools.push({
      description:
        typeof toolDef.description === "string" ? toolDef.description : "",
      inputSchema: jsonSchema,
      name,
      type: "function",
    })
    executors.set(name, {
      execute: toolDef.execute as ExecutableToolEntry["execute"],
      inputSchema: toolDef.inputSchema,
      name,
    })
  }

  return { dynamicTools, executors }
}

async function validateToolArguments(
  inputSchema: unknown,
  rawArgs: unknown
): Promise<{ error?: string; ok: boolean; value?: unknown }> {
  const parsedArgs =
    typeof rawArgs === "string"
      ? (() => {
          try {
            return JSON.parse(rawArgs) as unknown
          } catch {
            return rawArgs
          }
        })()
      : rawArgs

  if (
    inputSchema &&
    typeof inputSchema === "object" &&
    "safeParse" in inputSchema &&
    typeof (inputSchema as { safeParse?: unknown }).safeParse === "function"
  ) {
    const result = (
      inputSchema as {
        safeParse: (input: unknown) => {
          data?: unknown
          error?: { issues?: Array<{ message: string; path: PropertyKey[] }> }
          success: boolean
        }
      }
    ).safeParse(parsedArgs)

    if (result.success) {
      return { ok: true, value: result.data }
    }
    const issues = result.error?.issues
      ?.map((issue) =>
        issue.path.length > 0
          ? `${issue.path.map(String).join(".")}: ${issue.message}`
          : issue.message
      )
      .join("; ")
    return {
      error: `Invalid tool arguments: ${issues || "Schema validation failed."}`,
      ok: false,
    }
  }

  const schema = asSchema(inputSchema as Parameters<typeof asSchema>[0])
  if (schema.validate) {
    const validated = await schema.validate(parsedArgs)
    if (validated.success) {
      return { ok: true, value: validated.value }
    }
    return {
      error: `Invalid tool arguments: ${validated.error instanceof Error ? validated.error.message : "Schema validation failed."}`,
      ok: false,
    }
  }

  return { ok: true, value: parsedArgs }
}

function serializeToolOutput(output: unknown): string {
  if (typeof output === "string") return output
  if (output === undefined) return "OK"
  try {
    return JSON.stringify(output)
  } catch {
    return String(output)
  }
}

/** Options for {@link runCodexToolAgent}. */
export interface RunCodexToolAgentOptions {
  abortSignal?: AbortSignal
  agentLabel: string
  client?: CodexAppServerClient
  instructions: string
  maxSteps?: number
  messages: ModelMessage[]
  model?: string
  toolName: string
  tools: ToolSet
}

/**
 * Runs a single-pass studio tool agent through local `codex app-server`.
 * Exposes `skill` and the target domain tool via `dynamicTools`, stops as soon
 * as `toolName` produces a non-null result, and returns its typed output.
 */
export async function runCodexToolAgent<TOutput>(
  options: RunCodexToolAgentOptions
): Promise<TOutput> {
  const {
    abortSignal,
    agentLabel,
    client = getCodexAppServerClient(),
    instructions,
    maxSteps = AGENT_MAX_STEPS,
    messages,
    model = resolveCodexModelId(),
    toolName,
    tools,
  } = options

  const [{ dynamicTools, executors }, staged] = await Promise.all([
    prepareCodexDynamicTools(tools),
    stageImagesAndTextForCodex(flattenMessagesForCodex(messages)),
  ])

  let capturedOutput: TOutput | null = null
  let lastToolFailure: string | null = null
  let toolCallCount = 0

  const handleToolCall = async (
    params: CodexDynamicToolCallParams,
    controls: CodexDynamicToolCallControls
  ): Promise<CodexDynamicToolCallResponse> => {
    toolCallCount += 1
    if (toolCallCount > maxSteps) {
      lastToolFailure = `Maximum tool step limit (${maxSteps}) reached.`
      controls.interruptTurn()
      return {
        contentItems: [
          {
            text: lastToolFailure,
            type: "inputText",
          },
        ],
        success: false,
      }
    }

    const entry = executors.get(params.tool)
    if (!entry) {
      lastToolFailure = `Unknown tool "${params.tool}".`
      return {
        contentItems: [
          {
            text: `Unknown tool "${params.tool}". Available tools: ${[...executors.keys()].join(", ")}.`,
            type: "inputText",
          },
        ],
        success: false,
      }
    }

    const validated = await validateToolArguments(
      entry.inputSchema,
      params.arguments
    )
    if (!validated.ok) {
      lastToolFailure = validated.error ?? "Schema validation failed."
      return {
        contentItems: [
          {
            text: `${validated.error} Fix the arguments and call ${params.tool} again.`,
            type: "inputText",
          },
        ],
        success: false,
      }
    }

    try {
      const output = await entry.execute(validated.value, {
        abortSignal,
        messages,
        toolCallId: params.callId,
      })

      if (params.tool === toolName && output != null) {
        capturedOutput = output as TOutput
        controls.interruptTurn()
        return {
          contentItems: [{ text: "Completed.", type: "inputText" }],
          success: true,
        }
      }

      return {
        contentItems: [
          { text: serializeToolOutput(output), type: "inputText" },
        ],
        success: true,
      }
    } catch (error) {
      if (abortSignal?.aborted) {
        throw error
      }
      const message =
        error instanceof Error ? error.message : `${params.tool} failed.`
      lastToolFailure = message
      return {
        contentItems: [{ text: message, type: "inputText" }],
        success: false,
      }
    }
  }

  let turnFinalText = ""
  try {
    const turnResult = await client.runTurn({
      abortSignal,
      baseInstructions: instructions,
      developerInstructions: buildCodexToolGuardrail(dynamicTools, toolName),
      dynamicTools,
      effort: resolveCodexReasoningEffort(),
      input: staged.input,
      model,
      onDynamicToolCall: handleToolCall,
    })
    turnFinalText = turnResult.finalText
  } catch (error) {
    // If the target tool already succeeded and completed its work before an
    // interrupt race settled, return the captured result unless the user aborted.
    if (capturedOutput !== null && !abortSignal?.aborted) {
      return capturedOutput
    }
    throw error
  } finally {
    await staged.cleanup()
  }

  if (capturedOutput === null) {
    const detail = lastToolFailure ? compactFailureText(lastToolFailure) : ""
    console.error(
      `[codex-adapter] ${agentLabel} completed without invoking ${toolName}`,
      {
        finalTextPreview: compactFailureText(turnFinalText) || undefined,
        lastToolFailure: detail || undefined,
        toolCallCount,
      }
    )
    throw new CodexProviderError(
      "turn_failed",
      detail
        ? `${agentLabel} agent completed without invoking ${toolName} (${detail}).`
        : `${agentLabel} agent completed without invoking ${toolName}.`
    )
  }

  return capturedOutput
}

/** Options for {@link runCodexDirectorChat}. */
export interface RunCodexDirectorChatOptions {
  abortSignal?: AbortSignal
  client?: CodexAppServerClient
  instructions: string
  maxSteps?: number
  messages: ModelMessage[]
  model?: string
  onProposalToolSuccess: () => void
  onTextDelta: (text: string) => void
  proposalToolName: string
  tools: ToolSet
}

/**
 * Runs one streaming Epic Director chat reply through local `codex app-server`.
 * Streams `item/agentMessage/delta` chunks via `onTextDelta` and executes
 * `skill` / `proposeRevision` via `dynamicTools`.
 */
export async function runCodexDirectorChat(
  options: RunCodexDirectorChatOptions
): Promise<{ hasProposal: boolean; hasText: boolean }> {
  const {
    abortSignal,
    client = getCodexAppServerClient(),
    instructions,
    maxSteps = DIRECTOR_CHAT_MAX_STEPS,
    messages,
    model = resolveCodexModelId(),
    onProposalToolSuccess,
    onTextDelta,
    proposalToolName,
    tools,
  } = options

  const [{ dynamicTools, executors }, staged] = await Promise.all([
    prepareCodexDynamicTools(tools),
    stageImagesAndTextForCodex(flattenMessagesForCodex(messages)),
  ])

  let hasText = false
  let hasProposal = false
  let separateNextText = false
  let toolCallCount = 0

  const handleToolCall = async (
    params: CodexDynamicToolCallParams,
    controls: CodexDynamicToolCallControls
  ): Promise<CodexDynamicToolCallResponse> => {
    toolCallCount += 1
    if (toolCallCount > maxSteps) {
      controls.interruptTurn()
      return {
        contentItems: [
          {
            text: `Maximum tool step limit (${maxSteps}) reached.`,
            type: "inputText",
          },
        ],
        success: false,
      }
    }

    const entry = executors.get(params.tool)
    if (!entry) {
      return {
        contentItems: [
          {
            text: `Unknown tool "${params.tool}". Available tools: ${[...executors.keys()].join(", ")}.`,
            type: "inputText",
          },
        ],
        success: false,
      }
    }

    const validated = await validateToolArguments(
      entry.inputSchema,
      params.arguments
    )
    if (!validated.ok) {
      return {
        contentItems: [
          {
            text: `${validated.error} Fix the arguments and call ${params.tool} again.`,
            type: "inputText",
          },
        ],
        success: false,
      }
    }

    try {
      const output = await entry.execute(validated.value, {
        abortSignal,
        messages,
        toolCallId: params.callId,
      })

      if (params.tool === proposalToolName) {
        hasProposal = true
        onProposalToolSuccess()
      }
      if (hasText) {
        separateNextText = true
      }

      return {
        contentItems: [
          { text: serializeToolOutput(output), type: "inputText" },
        ],
        success: true,
      }
    } catch (error) {
      if (abortSignal?.aborted) {
        throw error
      }
      const message =
        error instanceof Error ? error.message : `${params.tool} failed.`
      return {
        contentItems: [{ text: message, type: "inputText" }],
        success: false,
      }
    }
  }

  try {
    const result = await client.runTurn({
      abortSignal,
      baseInstructions: instructions,
      developerInstructions: buildCodexToolGuardrail(dynamicTools),
      dynamicTools,
      effort: resolveCodexReasoningEffort(),
      input: staged.input,
      model,
      onDelta: (delta) => {
        if (!delta) return
        const chunk = separateNextText ? `\n\n${delta}` : delta
        hasText = true
        separateNextText = false
        onTextDelta(chunk)
      },
      onDynamicToolCall: handleToolCall,
      onItemCompleted: (item) => {
        if (item.type === "agentMessage" && hasText) {
          separateNextText = true
        }
      },
    })

    // Fallback when a server emits only completed agentMessage without deltas.
    if (!hasText && result.finalText.trim()) {
      hasText = true
      onTextDelta(result.finalText)
    }

    return { hasProposal, hasText }
  } finally {
    await staged.cleanup()
  }
}

/** Options for {@link runCodexVisionText}. */
export interface RunCodexVisionTextOptions {
  abortSignal?: AbortSignal
  client?: CodexAppServerClient
  imageDataUris: readonly string[]
  model?: string
  prompt: string
  system: string
}

/**
 * Runs a single-turn vision text request (no tools) through local
 * `codex app-server`, used by Step 01 wardrobe image analysis.
 */
export async function runCodexVisionText(
  options: RunCodexVisionTextOptions
): Promise<string> {
  const {
    abortSignal,
    client = getCodexAppServerClient(),
    imageDataUris,
    model = resolveCodexModelId(),
    prompt,
    system,
  } = options

  const staged = await stageImagesAndTextForCodex([
    ...imageDataUris.map((data) => ({
      data,
      mediaType: "image",
      type: "image" as const,
    })),
    { text: prompt, type: "text" },
  ])

  try {
    const result = await client.runTurn({
      abortSignal,
      baseInstructions: system,
      developerInstructions: CODEX_VISION_ONLY_GUARDRAIL,
      dynamicTools: [],
      effort: resolveCodexReasoningEffort(),
      input: staged.input,
      model,
    })
    return result.finalText
  } finally {
    await staged.cleanup()
  }
}
