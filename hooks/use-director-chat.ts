"use client"

import { getDefaultStore, useSetAtom } from "jotai"
import { useCallback } from "react"

import { regenerateDirectorVideo, streamDirectorChat } from "@/lib/api"
import {
  activeThreadIdAtom,
  characterPerformanceNotesAtom,
  characterVideoSheetsAtom,
  characterVoiceAccentsAtom,
  characterVoicesAtom,
  directorChatAtom,
  directorChatAttachmentsAtom,
  directorChatFocusSeqAtom,
  directorChatOpenAtom,
  directorChatReplyAtom,
  directorChatStatusAtom,
  directorChatUnreadAtom,
  directorRunAtom,
  directorTakesAtom,
  directorTechniqueAtom,
  effectiveDirectorTechniqueAtom,
  effectiveVideoModelAtom,
  requestCanvasFocusAtom,
} from "@/lib/atoms"
import {
  DIRECTOR_CHAT_HISTORY_LIMIT,
  DIRECTOR_CHAT_MAX_TAKES,
  DIRECTOR_CHAT_MESSAGE_MAX_LENGTH,
  resolveVideoModelOption,
} from "@/lib/pipeline/constants"
import type { DirectorChatHistoryMessage } from "@/lib/pipeline/director-chat"
import type { DirectorChatTakeContext } from "@/lib/pipeline/prompts"
import type {
  DirectorChatMessage,
  DirectorRevisionVideo,
  DirectorTake,
  DirectorVariationNumber,
  DirectorVideoResultItem,
} from "@/lib/pipeline/types"
import {
  createPendingProposal,
  dismissProposal as dismissProposalState,
  finishProposalRender,
  startProposalRender,
} from "@/lib/director/proposal-machine"
import {
  markError,
  useAbortableRun,
  withThreadJob,
  writeIfActiveThread,
  writeThreadField,
} from "@/lib/runs"
import { getErrorMessage } from "@/lib/utils"
import { withCastVoices } from "@/lib/utils/cast-selectors"

/** Longest error text sent back to the director as context. */
const CONTEXT_ERROR_MAX_LENGTH = 500

/** Reads the original run (Take 1) and every chat take the way the director sees them. */
function readTakeContexts(): DirectorChatTakeContext[] {
  const store = getDefaultStore()
  const toContext = (video: DirectorVideoResultItem) => ({
    error: video.error?.slice(0, CONTEXT_ERROR_MAX_LENGTH),
    prompt: video.prompt,
    stageArchitecture: video.stageArchitecture,
    status: video.status,
    styleLabel: video.styleLabel,
    variationNumber: video.variationNumber,
  })

  return [
    {
      takeNumber: 1,
      videos: (store.get(directorRunAtom)?.videos ?? []).map(toContext),
    },
    ...store.get(directorTakesAtom).map((take) => ({
      takeNumber: take.takeNumber,
      videos: take.videos.map(toContext),
    })),
  ].filter((take) => take.videos.length > 0)
}

/** Maps the stored chat to the compact history the server reads, dropping studio notes and empty replies. */
function toHistory(
  messages: readonly DirectorChatMessage[]
): DirectorChatHistoryMessage[] {
  return messages
    .flatMap((message): DirectorChatHistoryMessage[] => {
      if (message.role === "note") return []
      if (
        message.role === "assistant" &&
        !message.text.trim() &&
        !message.proposal
      ) {
        return []
      }

      return [
        {
          attachments: message.attachments,
          proposal: message.proposal && {
            state: message.proposal.state,
            summary: message.proposal.summary,
            videos: message.proposal.videos.map(
              ({ changeNote, variationNumber }) => ({
                changeNote,
                variationNumber,
              })
            ),
          },
          role: message.role,
          text: message.text.slice(0, DIRECTOR_CHAT_MESSAGE_MAX_LENGTH),
        },
      ]
    })
    .slice(-DIRECTOR_CHAT_HISTORY_LIMIT)
}

/**
 * Custom hook managing the Step 10 director chat: the user talks the drafts
 * over with the Epic Director (`POST /api/director-chat`), the director may
 * propose a revision, and the user renders it as a new take
 * (`PUT /api/director-videos`, one call per draft).
 *
 * Nothing renders until the user approves a proposal. The director's reply
 * streams into `directorChatReplyAtom` and joins the saved chat when complete.
 */
export function useDirectorChat() {
  const chatRun = useAbortableRun()
  const setChat = useSetAtom(directorChatAtom)
  const setReply = useSetAtom(directorChatReplyAtom)
  const setOpen = useSetAtom(directorChatOpenAtom)
  const setUnread = useSetAtom(directorChatUnreadAtom)
  const setAttachments = useSetAtom(directorChatAttachmentsAtom)
  const setFocusSeq = useSetAtom(directorChatFocusSeqAtom)
  const setTakes = useSetAtom(directorTakesAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  /** Asks the director to answer the conversation as it stands, streaming the reply into the chat. */
  async function requestReply(): Promise<void> {
    const store = getDefaultStore()
    const inputs = store.get(directorRunAtom)?.inputs
    if (!inputs) return

    const threadId = store.get(activeThreadIdAtom)
    const controller = chatRun.start()
    const reply: DirectorChatMessage = {
      createdAt: Date.now(),
      id: crypto.randomUUID(),
      role: "assistant",
      text: "",
    }
    setReply(reply)

    const finish = (error?: string) =>
      writeIfActiveThread(threadId, () => {
        const current = store.get(directorChatReplyAtom)
        if (current?.id !== reply.id) return
        const final = error === undefined ? current : { ...current, error }
        setChat((prev) => [...prev, final])
        setReply(null)
        if (!store.get(directorChatOpenAtom)) setUnread(true)
      })

    const selectedTechnique = store.get(directorTechniqueAtom)
    const directorTechnique =
      selectedTechnique !== "auto"
        ? selectedTechnique
        : (inputs.directorTechnique ?? store.get(effectiveDirectorTechniqueAtom))

    try {
      await streamDirectorChat(
        {
          brief: inputs.brief,
          cameraReport: inputs.cameraReport,
          characterSheets: withCastVoices(
            inputs.characterSheets,
            store.get(characterVoicesAtom),
            store.get(characterVideoSheetsAtom),
            store.get(characterPerformanceNotesAtom),
            store.get(characterVoiceAccentsAtom)
          ),
          directorTechnique,
          durationSeconds: inputs.durationSeconds,
          frames: inputs.frames,
          messages: toHistory(store.get(directorChatAtom)),
          takes: readTakeContexts(),
          threadId,
          videoModel: store.get(effectiveVideoModelAtom),
        },
        (event) => {
          if (controller.signal.aborted) return

          writeIfActiveThread(threadId, () => {
            setReply((current) => {
              if (current?.id !== reply.id) return current
              if (event.type === "chat.delta") {
                return { ...current, text: current.text + event.text }
              }
              if (event.type === "chat.proposal") {
                return {
                  ...current,
                  proposal: createPendingProposal(event.proposal),
                }
              }
              return current
            })
          })
        },
        controller.signal
      )
      if (controller.signal.aborted) return
      finish()
    } catch (error) {
      if (controller.signal.aborted) return
      finish(getErrorMessage(error, "The director could not reply."))
    }
  }

  /** Adds the user's message to the chat, with any attached drafts, and asks the director to reply. */
  async function sendMessage(rawText: string): Promise<void> {
    const store = getDefaultStore()
    const text = rawText.trim().slice(0, DIRECTOR_CHAT_MESSAGE_MAX_LENGTH)
    const hasDrafts = (store.get(directorRunAtom)?.videos.length ?? 0) > 0
    if (
      !text ||
      !hasDrafts ||
      store.get(directorChatStatusAtom) === "streaming"
    ) {
      return
    }

    const attachments = store.get(directorChatAttachmentsAtom)
    setChat((prev) => [
      ...prev,
      {
        attachments: attachments.length > 0 ? attachments : undefined,
        createdAt: Date.now(),
        id: crypto.randomUUID(),
        role: "user",
        text,
      },
    ])
    setAttachments([])
    await requestReply()
  }

  /** Drops the failed reply and asks the director to answer the last message again. */
  async function retryReply(): Promise<void> {
    const store = getDefaultStore()
    if (store.get(directorChatStatusAtom) === "streaming") return

    setChat((prev) => {
      const last = prev.at(-1)
      return last?.role === "assistant" && last.error ? prev.slice(0, -1) : prev
    })
    await requestReply()
  }

  /** Stops the reply being written and keeps what the director said so far. */
  function stopReply(): void {
    const store = getDefaultStore()
    chatRun.reset()

    const partial = store.get(directorChatReplyAtom)
    if (partial && (partial.text.trim() || partial.proposal)) {
      setChat((prev) => [...prev, partial])
    }
    setReply(null)
  }

  /** Aborts the reply and clears what only belonged to the thread being left (thread switch or reset). */
  const resetDirectorChat = useCallback(() => {
    chatRun.reset()
    setReply(null)
    setAttachments([])
    setUnread(false)
  }, [chatRun, setAttachments, setReply, setUnread])

  /** Opens the chat with the draft attached, so the user can say what is wrong with it. */
  function discussDirectorVideo(
    takeNumber: number,
    variationNumber: DirectorVariationNumber
  ): void {
    setAttachments((prev) =>
      prev.some(
        (item) =>
          item.takeNumber === takeNumber &&
          item.variationNumber === variationNumber
      )
        ? prev
        : [...prev, { takeNumber, variationNumber }]
    )
    setOpen(true)
    setUnread(false)
    setFocusSeq((prev) => prev + 1)
  }

  /** Removes one attached draft from the message being composed. */
  function removeAttachment(
    takeNumber: number,
    variationNumber: DirectorVariationNumber
  ): void {
    setAttachments((prev) =>
      prev.filter(
        (item) =>
          item.takeNumber !== takeNumber ||
          item.variationNumber !== variationNumber
      )
    )
  }

  /** Sets the state of the proposal inside one chat message. */
  function patchProposal(
    messageId: string,
    patch: (
      proposal: NonNullable<DirectorChatMessage["proposal"]>
    ) => NonNullable<DirectorChatMessage["proposal"]>
  ): void {
    setChat((prev) =>
      prev.map((message) =>
        message.id === messageId && message.proposal
          ? { ...message, proposal: patch(message.proposal) }
          : message
      )
    )
  }

  /** Puts a studio remark in the chat that the director never reads. */
  function addNote(text: string): void {
    setChat((prev) => [
      ...prev,
      { createdAt: Date.now(), id: crypto.randomUUID(), role: "note", text },
    ])
  }

  /**
   * Renders a proposal as a new take: one `PUT /api/director-videos` per
   * revised draft, in parallel, beside the original drafts. `editedVideos`
   * carries any prompt the user changed in the proposal card.
   */
  async function renderProposal(
    messageId: string,
    editedVideos?: readonly DirectorRevisionVideo[]
  ): Promise<void> {
    const store = getDefaultStore()
    const proposal = store
      .get(directorChatAtom)
      .find((message) => message.id === messageId)?.proposal
    const inputs = store.get(directorRunAtom)?.inputs
    if (!proposal || proposal.state !== "pending" || !inputs) return

    const existingTakes = store.get(directorTakesAtom)
    if (existingTakes.length + 1 >= DIRECTOR_CHAT_MAX_TAKES) {
      addNote(
        `The studio keeps at most ${DIRECTOR_CHAT_MAX_TAKES} takes. Start a new director run to continue.`
      )
      return
    }

    const threadId = store.get(activeThreadIdAtom)
    const videoModel = store.get(effectiveVideoModelAtom)
    const videoModelOption = resolveVideoModelOption(videoModel)
    const startedAt = Date.now()
    const videos = [...(editedVideos ?? proposal.videos)]
    const take: DirectorTake = {
      createdAt: startedAt,
      id: crypto.randomUUID(),
      proposalId: proposal.id,
      takeNumber:
        Math.max(1, ...existingTakes.map((item) => item.takeNumber)) + 1,
      videos: videos.map((video) => ({
        durationSeconds: inputs.durationSeconds,
        prompt: video.prompt,
        resolution: videoModelOption.directorResolution,
        stageArchitecture: video.stageArchitecture,
        startedAt,
        status: "generating",
        styleLabel: video.styleLabel,
        variationNumber: video.variationNumber,
        videoModel,
      })),
    }

    setTakes((prev) => [...prev, take])
    patchProposal(messageId, (current) =>
      startProposalRender(current, take.id, videos)
    )
    requestCanvasFocus({
      directorTakeRow: existingTakes.length,
      reason: "user",
      stepId: "director",
    })

    await withThreadJob(threadId, async () => {
      await Promise.all(
        videos.map(async (video) => {
          const { variationNumber } = video
          try {
            const rendered = await regenerateDirectorVideo({
              characterSheets: withCastVoices(
                inputs.characterSheets,
                store.get(characterVoicesAtom),
                store.get(characterVideoSheetsAtom),
                store.get(characterPerformanceNotesAtom),
                store.get(characterVoiceAccentsAtom)
              ),
              durationSeconds: inputs.durationSeconds,
              frames: inputs.frames,
              threadId,
              video: {
                prompt: video.prompt,
                stageArchitecture: video.stageArchitecture,
                styleLabel: video.styleLabel,
                variationNumber,
              },
              videoModel,
            })
            writeThreadField(threadId, "directorTakes", (prev) =>
              prev.map((item) =>
                item.id === take.id
                  ? {
                      ...item,
                      videos: item.videos.map((current) =>
                        current.variationNumber === variationNumber
                          ? rendered
                          : current
                      ),
                    }
                  : item
              )
            )
          } catch (error) {
            const message = getErrorMessage(error, "Director draft failed.")
            writeThreadField(threadId, "directorTakes", (prev) =>
              prev.map((item) =>
                item.id === take.id
                  ? {
                      ...item,
                      videos: item.videos.map((current) =>
                        current.variationNumber === variationNumber
                          ? markError(current, message)
                          : current
                      ),
                    }
                  : item
              )
            )
          }
        })
      )

      writeThreadField(threadId, "directorChat", (prev) =>
        prev.map((message) =>
          message.id === messageId && message.proposal
            ? { ...message, proposal: finishProposalRender(message.proposal) }
            : message
        )
      )
    })
  }

  /** Dismisses a proposal the user does not want to render. */
  function dismissProposal(messageId: string): void {
    patchProposal(messageId, dismissProposalState)
  }

  return {
    discussDirectorVideo,
    dismissProposal,
    removeAttachment,
    renderProposal,
    resetDirectorChat,
    retryReply,
    sendMessage,
    stopReply,
  }
}
