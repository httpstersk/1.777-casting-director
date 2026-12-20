"use client"

import { useAtomValue } from "jotai"
import { type KeyboardEvent, useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { directorChatFocusSeqAtom } from "@/lib/atoms"
import { SendIcon, StopIcon } from "@/lib/icons"
import { DIRECTOR_CHAT_MESSAGE_MAX_LENGTH } from "@/lib/pipeline/constants"
import type {
  DirectorChatAttachment,
  DirectorVariationNumber,
} from "@/lib/pipeline/types"

import { DraftChip } from "./draft-chip"

const SUGGESTIONS = [
  "Face drifts mid-shot",
  "Slower, moodier pacing",
  "Try a different ending",
] as const

/** Props for {@link ChatComposer}. */
export interface ChatComposerProps {
  attachments: readonly DirectorChatAttachment[]
  /** True before any draft exists: there is nothing to talk about yet. */
  isDisabled: boolean
  isStreaming: boolean
  onRemoveAttachment: (
    takeNumber: number,
    variationNumber: DirectorVariationNumber
  ) => void
  onSend: (text: string) => void
  onStop: () => void
  /** Offers starter phrases while the conversation is empty. */
  showSuggestions: boolean
}

/**
 * Message field of the director chat. Enter sends, Shift+Enter adds a line,
 * and the send button turns into Stop while the director is replying.
 */
export function ChatComposer({
  attachments,
  isDisabled,
  isStreaming,
  onRemoveAttachment,
  onSend,
  onStop,
  showSuggestions,
}: ChatComposerProps) {
  const [text, setText] = useState("")
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const focusSeq = useAtomValue(directorChatFocusSeqAtom)

  // Focus arrives in the same update that opens the sidebar, so wait a frame
  // for the panel to stop being inert.
  useEffect(() => {
    if (focusSeq === 0) return
    const frameId = window.requestAnimationFrame(() => {
      textareaRef.current?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frameId)
  }, [focusSeq])

  const canSend = !isDisabled && !isStreaming && text.trim().length > 0

  function submit() {
    if (!canSend) return
    onSend(text)
    setText("")
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    ) {
      return
    }
    event.preventDefault()
    submit()
  }

  function applySuggestion(suggestion: string) {
    setText(suggestion)
    textareaRef.current?.focus()
  }

  return (
    <form
      className="flex shrink-0 flex-col gap-2 p-2.5 pt-1"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {showSuggestions && !isDisabled && !text && (
        <div className="flex flex-wrap gap-1.5 px-0.5">
          {SUGGESTIONS.map((suggestion) => (
            <Button
              key={suggestion}
              onClick={() => applySuggestion(suggestion)}
              size="xs"
              type="button"
              variant="secondary"
            >
              {suggestion}
            </Button>
          ))}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1 px-0.5">
          {attachments.map((attachment) => (
            <DraftChip
              attachment={attachment}
              key={`${attachment.takeNumber}:${attachment.variationNumber}`}
              onRemove={() =>
                onRemoveAttachment(
                  attachment.takeNumber,
                  attachment.variationNumber
                )
              }
            />
          ))}
        </div>
      )}

      <div className="relative">
        <label className="sr-only" htmlFor="director-chat-message">
          Message the director
        </label>
        <Textarea
          className="field-sizing-content max-h-48 min-h-19 pr-12"
          disabled={isDisabled}
          id="director-chat-message"
          maxLength={DIRECTOR_CHAT_MESSAGE_MAX_LENGTH}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isDisabled
              ? "Direct the drafts first"
              : "What should change in the next take?"
          }
          ref={textareaRef}
          rows={3}
          value={text}
        />
        <div className="absolute right-2 bottom-2">
          {isStreaming ? (
            <Button
              aria-label="Stop the reply"
              onClick={onStop}
              size="icon-sm"
              title="Stop"
              type="button"
              variant="secondary"
            >
              <StopIcon aria-hidden="true" weight="fill" />
            </Button>
          ) : (
            <Button
              aria-label="Send message"
              disabled={!canSend}
              size="icon-sm"
              title="Send (Enter)"
              type="submit"
            >
              <SendIcon aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </form>
  )
}
