import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { ErrorIcon, RegenerateIcon } from "@/lib/icons"
import type { DirectorChatMessage } from "@/lib/pipeline/types"

import { DraftChip } from "./draft-chip"

/** Props for {@link ChatMessage}. */
export interface ChatMessageProps {
  /** Proposal card rendered under the director's words. */
  children?: ReactNode
  /** True for the reply the director is still writing. */
  isLive?: boolean
  message: DirectorChatMessage
  /** Shown on a failed reply that can be asked again. */
  onRetry?: () => void
}

/** One entry of the director chat: the user's message, the director's reply, or a studio note. */
export function ChatMessage({
  children,
  isLive = false,
  message,
  onRetry,
}: ChatMessageProps) {
  if (message.role === "note") {
    return (
      <li className="flex items-center gap-2.5 text-muted-foreground">
        <span aria-hidden="true" className="h-px flex-1 bg-foreground/10" />
        <span className="max-w-[80%] text-center text-pretty">
          {message.text}
        </span>
        <span aria-hidden="true" className="h-px flex-1 bg-foreground/10" />
      </li>
    )
  }

  if (message.role === "user") {
    return (
      <li className="flex flex-col items-end gap-1.5 pl-8">
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1">
            {message.attachments.map((attachment) => (
              <DraftChip
                attachment={attachment}
                key={`${attachment.takeNumber}:${attachment.variationNumber}`}
              />
            ))}
          </div>
        )}
        <p className="rounded-field bg-secondary px-3 py-2 leading-relaxed break-words whitespace-pre-wrap text-foreground">
          <span className="sr-only">You: </span>
          {message.text}
        </p>
      </li>
    )
  }

  const isThinking = isLive && !message.text && !message.proposal

  return (
    <li className="flex flex-col gap-1.5">
      <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
        Director
        {isLive && (
          <Spinner
            className="text-foreground"
            label="The director is replying"
            size="xs"
          />
        )}
      </span>
      {message.text && (
        <p className="leading-relaxed break-words whitespace-pre-wrap text-foreground">
          {message.text}
        </p>
      )}
      {isThinking && (
        <p className="text-shimmer text-foreground">Thinking it over…</p>
      )}
      {children}
      {message.error && (
        <div className="flex flex-wrap items-center gap-2 text-destructive">
          <ErrorIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1 break-words">{message.error}</span>
          {onRetry && (
            <Button onClick={onRetry} size="xs" variant="secondary">
              <RegenerateIcon aria-hidden="true" />
              Retry
            </Button>
          )}
        </div>
      )}
    </li>
  )
}
