import { openai } from "@ai-sdk/openai"
import {
  type ModelMessage,
  stepCountIs,
  type TextStreamPart,
  ToolLoopAgent,
  type ToolSet,
} from "ai"

import { createSkillLoaderTool } from "@/lib/skill-cache"

import { toImageParts } from "./agent-runner"
import { runCodexDirectorChat } from "./codex-adapter"
import {
  type AgentProviderId,
  DIRECTOR_CHAT_HISTORY_LIMIT,
  DIRECTOR_CHAT_MAX_STEPS,
  type DirectorTechniqueId,
  resolveAgentModelId,
  resolveAgentProvider,
  resolveCharacterLabel,
  ToolName,
} from "./constants"
import { resolveDirectorReferences } from "./director-references"
import type { DirectorChatStreamEvent, EmitEvent } from "./events"
import {
  buildDirectorChatSystemPrompt,
  resolveDirectorSkillName,
} from "./prompts"
import type { DirectorChatTakeContext } from "./prompts"
import { createProposeRevisionTool } from "./tools"
import type {
  DirectorCameraReport,
  DirectorCastRef,
  DirectorFrameRef,
  DirectorRevisionProposal,
} from "./types"
import { resolveVideoModelOption, type VideoModelId } from "./video-models"

/** One earlier chat message, trimmed to what the director needs to remember. */
export interface DirectorChatHistoryMessage {
  /** Drafts the user attached to this message. */
  attachments?: readonly { takeNumber: number; variationNumber: number }[]
  /** Revision the director proposed with this reply, without its prompts. */
  proposal?: Pick<DirectorRevisionProposal, "state" | "summary"> & {
    videos: readonly { changeNote: string; variationNumber: number }[]
  }
  role: "assistant" | "user"
  text: string
}

/** Options for {@link runDirectorChat}. */
export interface RunDirectorChatOptions {
  /** Optional abort signal that stops the reply when the user presses Stop. */
  abortSignal?: AbortSignal
  /** Optional backend provider override (`"openai"` or `"codex"`). */
  agentProvider?: AgentProviderId
  /** Optional creative brief the drafts were directed from. */
  brief?: string
  /** Optional Camera Report read from the scene still. */
  cameraReport?: DirectorCameraReport
  /** Selected characters' sheets, each with its voice when one is set. */
  characterSheets: readonly DirectorCastRef[]
  /** Optional explicit prompting technique override (`scene-director-seedance` or `scene-director-muse`). */
  directorTechnique?: DirectorTechniqueId
  /** Setpiece duration in seconds applied to every draft. */
  durationSeconds: number
  /** Stream event emitter for the reply text and the proposal. */
  emit: EmitEvent<DirectorChatStreamEvent>
  /** Selected Step 08 stills, referenced after the character sheets. */
  frames: readonly DirectorFrameRef[]
  /** Conversation so far, ending with the user's newest message. */
  messages: readonly DirectorChatHistoryMessage[]
  /** Every take so far, original run first. */
  takes: readonly DirectorChatTakeContext[]
  /** Video model the drafts render on; selects the director skill. */
  videoModel?: VideoModelId
}

/** Spells out a proposal in a past reply, so the director remembers what it offered. */
function describeEarlierProposal(
  proposal: NonNullable<DirectorChatHistoryMessage["proposal"]>
): string {
  const state =
    proposal.state === "pending"
      ? "the user has not rendered it"
      : proposal.state === "dismissed"
        ? "the user dismissed it"
        : "the user rendered it"
  const slots = proposal.videos
    .map((video) => `V${video.variationNumber}: ${video.changeNote}`)
    .join(" ")

  return `[You proposed a revision (${state}). ${proposal.summary} ${slots}]`
}

/** Maps the stored chat to model messages and puts the reference images on the first user turn. */
function buildModelMessages(
  history: readonly DirectorChatHistoryMessage[],
  referenceImages: readonly string[]
): ModelMessage[] {
  const recent = history.slice(-DIRECTOR_CHAT_HISTORY_LIMIT)
  const firstUserIndex = recent.findIndex((message) => message.role === "user")
  const usable = firstUserIndex < 0 ? [] : recent.slice(firstUserIndex)

  return usable.map((message, index): ModelMessage => {
    if (message.role === "assistant") {
      const text = [
        message.text,
        message.proposal ? describeEarlierProposal(message.proposal) : null,
      ]
        .filter((part): part is string => Boolean(part?.trim()))
        .join("\n\n")

      return { content: text, role: "assistant" }
    }

    const about = message.attachments?.length
      ? `(About: ${message.attachments
          .map((item) => `Take ${item.takeNumber} · V${item.variationNumber}`)
          .join(", ")}) `
      : ""
    const text = `${about}${message.text}`

    return index === 0
      ? {
          content: [
            ...toImageParts(referenceImages),
            { text, type: "text" as const },
          ],
          role: "user",
        }
      : { content: text, role: "user" }
  })
}

type ReplyProgress = {
  hasText: boolean
  hasProposal: boolean
  separateNextText: boolean
}

function advanceReply(
  state: ReplyProgress,
  part: TextStreamPart<ToolSet>
): { state: ReplyProgress; event?: DirectorChatStreamEvent } {
  switch (part.type) {
    case "text-delta":
      if (!part.text) return { state }
      return {
        state: { ...state, hasText: true, separateNextText: false },
        event: {
          text: state.separateNextText ? `\n\n${part.text}` : part.text,
          type: "chat.delta",
        },
      }
    case "finish-step":
      return { state: { ...state, separateNextText: state.hasText } }
    case "tool-result":
      return {
        state:
          part.toolName === ToolName.ProposeRevision
            ? { ...state, hasProposal: true }
            : state,
      }
    case "error":
      throw part.error instanceof Error
        ? part.error
        : new Error("The director could not reply.")
    default:
      return { state }
  }
}

/**
 * Runs one Epic Director chat reply. The director reads the drafts' prompts and
 * the user's messages, streams plain-text `chat.delta` events, and may call
 * `proposeRevision` once to show a `chat.proposal`. It never renders video.
 *
 * @param options - References, brief, takes, conversation, and `emit`.
 * @throws When the director produces neither text nor a proposal.
 */
export async function runDirectorChat(
  options: RunDirectorChatOptions
): Promise<void> {
  const {
    abortSignal,
    agentProvider,
    brief,
    cameraReport,
    characterSheets,
    directorTechnique,
    durationSeconds,
    emit,
    frames,
    messages,
    takes,
    videoModel,
  } = options

  const skillName = resolveDirectorSkillName(videoModel, directorTechnique)
  const skill = createSkillLoaderTool([skillName])
  const { orderedReferenceImages, videoSheets = [], voices } =
    await resolveDirectorReferences({
      characterSheets,
      frames,
      skipVideoUpload: true,
      skipVoiceDataUri: true,
    })

  const supportsVideoReferences =
    resolveVideoModelOption(videoModel).supportsVideoReferences
  const proposeRevision = createProposeRevisionTool({ emit })
  const systemPrompt = buildDirectorChatSystemPrompt({
    brief,
    cameraReport,
    characterLabels: characterSheets.map((sheet) =>
      resolveCharacterLabel(sheet.variantNumber, sheet.label)
    ),
    directorTechnique: skillName,
    durationSeconds,
    frames,
    skillInstructions: `Available skill for the \`skill\` tool: "${skillName}".`,
    takes,
    videoModel,
    videoSheetRefs: supportsVideoReferences
      ? videoSheets.map((sheet) => ({
          label: sheet.label,
          signatureNotes: sheet.signatureNotes,
        }))
      : [],
    voicedAccentOverrides: voices.flatMap((voice) =>
      voice.voiceAccent
        ? [{ label: voice.label, voiceAccent: voice.voiceAccent }]
        : []
    ),
    voicedLabels: voices.map((voice) => voice.label),
  })
  const modelMessages = buildModelMessages(messages, orderedReferenceImages)
  const chatTools = { [ToolName.ProposeRevision]: proposeRevision, skill }

  if (resolveAgentProvider(agentProvider) === "codex") {
    const progress = await runCodexDirectorChat({
      abortSignal,
      instructions: systemPrompt,
      maxSteps: DIRECTOR_CHAT_MAX_STEPS,
      messages: modelMessages,
      onProposalToolSuccess: () => undefined,
      onTextDelta: (text) => emit({ text, type: "chat.delta" }),
      proposalToolName: ToolName.ProposeRevision,
      tools: chatTools,
    })

    if (!progress.hasText && !progress.hasProposal) {
      throw new Error("The director did not reply. Try sending it again.")
    }
    return
  }

  const agent = new ToolLoopAgent({
    instructions: systemPrompt,
    maxRetries: 0,
    model: openai(resolveAgentModelId()),
    stopWhen: stepCountIs(DIRECTOR_CHAT_MAX_STEPS),
    tools: chatTools,
  })

  const result = await agent.stream({
    abortSignal,
    messages: modelMessages,
  })

  const reply = {
    progress: { hasText: false, hasProposal: false, separateNextText: false },
  }
  for await (const part of result.fullStream) {
    const { state, event } = advanceReply(reply.progress, part)
    reply.progress = state
    if (event) emit(event)
  }

  if (!reply.progress.hasText && !reply.progress.hasProposal) {
    throw new Error("The director did not reply. Try sending it again.")
  }
}
