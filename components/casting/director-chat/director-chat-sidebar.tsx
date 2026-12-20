"use client"

import { atom, useAtomValue, useSetAtom } from "jotai"

import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { useIsMobile } from "@/hooks/use-mobile"
import { useWindowKeydown } from "@/hooks/use-window-keydown"
import {
  directorChatAtom,
  directorChatAttachmentsAtom,
  directorChatOpenAtom,
  directorChatReplyAtom,
  directorChatStatusAtom,
  directorRunAtom,
  activeThreadIdAtom,
  toggleDirectorChatAtom,
} from "@/lib/atoms"
import { CloseIcon } from "@/lib/icons"
import type {
  DirectorRevisionVideo,
  DirectorVariationNumber,
} from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

import { STUDIO_SIDEBAR_MOTION } from "../studio-shell"

import { ChatComposer } from "./chat-composer"
import { ChatMessage } from "./chat-message"
import { ProposalCard } from "./proposal-card"

/** True once the original run has drafts the director can talk about. */
const hasDirectorDraftsAtom = atom(
  (get) => (get(directorRunAtom)?.videos.length ?? 0) > 0
)

/** Chat actions the sidebar triggers; all of them come from `useCastingWorkflow`. */
export interface DirectorChatSidebarProps {
  onDismissProposal: (messageId: string) => void
  onRemoveAttachment: (
    takeNumber: number,
    variationNumber: DirectorVariationNumber
  ) => void
  onRenderProposal: (
    messageId: string,
    editedVideos?: readonly DirectorRevisionVideo[]
  ) => Promise<void>
  onRetryReply: () => Promise<void>
  onSendMessage: (text: string) => Promise<void>
  onStopReply: () => void
}

/** Message log that subscribes independently to frequent streaming reply updates. */
function DirectorChatMessages({
  onDismissProposal,
  onRenderProposal,
  onRetryReply,
}: Pick<
  DirectorChatSidebarProps,
  "onDismissProposal" | "onRenderProposal" | "onRetryReply"
>) {
  const chat = useAtomValue(directorChatAtom)
  const reply = useAtomValue(directorChatReplyAtom)
  const status = useAtomValue(directorChatStatusAtom)
  const hasDrafts = useAtomValue(hasDirectorDraftsAtom)

  const isStreaming = status === "streaming"
  const hasConversation =
    reply !== null || chat.some((message) => message.role !== "note")
  const lastMessage = chat.at(-1)

  const renderProposal = (
    messageId: string,
    editedVideos?: readonly DirectorRevisionVideo[]
  ) => void onRenderProposal(messageId, editedVideos)

  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-5 pt-1 pb-4">
      <div className="flex flex-col gap-4">
        {!hasConversation && (
          <div className="flex flex-col gap-2 leading-5 text-pretty text-muted-foreground">
            {hasDrafts ? (
              <>
                <p>
                  Tell the director what is off, or where to take the film next.
                  It proposes a revision, and nothing renders until you press
                  Render.
                </p>
                <p>
                  It reads the prompts and your notes. It cannot watch the
                  videos, so describe what you see.
                </p>
              </>
            ) : (
              <p>
                Direct the drafts in Director first. Then talk them over here
                and render new takes beside them.
              </p>
            )}
          </div>
        )}

        <ol
          aria-label="Director chat"
          className="flex flex-col gap-4"
          role="log"
        >
          {chat.map((message) => (
            <ChatMessage
              key={message.id}
              message={message}
              onRetry={
                message === lastMessage && message.error && !isStreaming
                  ? () => void onRetryReply()
                  : undefined
              }
            >
              {message.proposal && (
                <ProposalCard
                  messageId={message.id}
                  onDismiss={onDismissProposal}
                  onRender={renderProposal}
                  proposal={message.proposal}
                />
              )}
            </ChatMessage>
          ))}
          {reply && (
            <ChatMessage isLive key={reply.id} message={reply}>
              {reply.proposal && (
                <ProposalCard
                  isLive
                  messageId={reply.id}
                  onDismiss={onDismissProposal}
                  onRender={renderProposal}
                  proposal={reply.proposal}
                />
              )}
            </ChatMessage>
          )}
        </ol>
      </div>
    </div>
  )
}

/** Header, message log, and composer of the director chat; shared by the desktop sidebar and the mobile sheet. */
function DirectorChatPanel({
  onClose,
  onDismissProposal,
  onRemoveAttachment,
  onRenderProposal,
  onRetryReply,
  onSendMessage,
  onStopReply,
}: DirectorChatSidebarProps & { onClose: () => void }) {
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const chat = useAtomValue(directorChatAtom)
  const attachments = useAtomValue(directorChatAttachmentsAtom)
  const status = useAtomValue(directorChatStatusAtom)
  const hasDrafts = useAtomValue(hasDirectorDraftsAtom)
  const isStreaming = status === "streaming"
  const hasConversation =
    isStreaming || chat.some((message) => message.role !== "note")

  return (
    <div className="flex size-full min-h-0 flex-col text-xs">
      <header className="flex shrink-0 items-center justify-between gap-3 p-2.5 pl-5">
        <h2 className="font-medium text-foreground">Director</h2>
        <Button
          aria-label="Close director chat"
          onClick={onClose}
          size="icon-sm"
          title="Close (⌘J)"
          variant="ghost"
        >
          <CloseIcon aria-hidden="true" />
        </Button>
      </header>

      <DirectorChatMessages
        onDismissProposal={onDismissProposal}
        onRenderProposal={onRenderProposal}
        onRetryReply={onRetryReply}
      />

      <ChatComposer
        attachments={attachments}
        isDisabled={!hasDrafts}
        isStreaming={isStreaming}
        key={activeThreadId}
        onRemoveAttachment={onRemoveAttachment}
        onSend={(text) => void onSendMessage(text)}
        onStop={onStopReply}
        showSuggestions={!hasConversation}
      />
    </div>
  )
}

/**
 * Right-hand director chat. On desktop it floats over the canvas like the
 * thread sidebar does; on mobile it is a sheet. ⌘J (Ctrl+J) toggles it.
 */
export function DirectorChatSidebar(props: DirectorChatSidebarProps) {
  const isMobile = useIsMobile()
  const isOpen = useAtomValue(directorChatOpenAtom)
  const setChatOpen = useSetAtom(toggleDirectorChatAtom)

  useWindowKeydown((event) => {
    if (
      event.key.toLowerCase() !== "j" ||
      !(event.metaKey || event.ctrlKey) ||
      event.altKey ||
      event.shiftKey
    ) {
      return
    }
    event.preventDefault()
    setChatOpen()
  })

  const close = () => setChatOpen(false)

  if (isMobile) {
    return (
      <Sheet onOpenChange={(open) => setChatOpen(open)} open={isOpen}>
        <SheetContent className="p-0" showCloseButton={false} side="right">
          <SheetTitle className="sr-only">Director chat</SheetTitle>
          <DirectorChatPanel {...props} onClose={close} />
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <aside
      aria-label="Director chat"
      className={cn(
        "fixed inset-y-0 right-0 z-40 hidden w-(--sidebar-width) p-2 md:block",
        STUDIO_SIDEBAR_MOTION,
        isOpen ? "translate-x-0" : "invisible translate-x-full"
      )}
      inert={!isOpen}
    >
      <div className="flex size-full flex-col overflow-hidden rounded-group bg-sidebar text-sidebar-foreground">
        <DirectorChatPanel {...props} onClose={close} />
      </div>
    </aside>
  )
}
