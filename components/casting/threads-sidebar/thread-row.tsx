"use client"

import Image from "next/image"
import type { FocusEvent, KeyboardEvent } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { CheckIcon, CloseIcon, DeleteIcon, RenameIcon } from "@/lib/icons"
import type { CastingThread } from "@/lib/storage"
import { cn } from "@/lib/utils"

import {
  formatRelativeTime,
  getThreadPreviewThumbnail,
  getThreadStageLabel,
  threadHasActiveWork,
} from "./thread-summary"

/**
 * Marks the rename-cancel button so the title input's `onBlur` handler can tell
 * "focus is leaving toward Cancel" apart from "focus is leaving anywhere else"
 * and skip its auto-commit accordingly.
 */
const CANCEL_BUTTON_MARKER = "data-threads-sidebar-cancel-button"

/** Live state and callbacks for the one row that is currently being renamed. */
export interface ThreadRename {
  onCancel: () => void
  onChange: (value: string) => void
  onCommit: () => void
  title: string
}

/** Props for {@link ThreadRow}. */
export interface ThreadRowProps {
  isActive: boolean
  onDelete: (threadId: string) => void
  onSelect: (threadId: string) => void
  onStartRename: (thread: CastingThread) => void
  /** Non-null while this row is in rename mode. */
  rename: ThreadRename | null
  thread: CastingThread
}

/**
 * One thread in the sidebar list: a portrait thumbnail, the title, and the
 * pipeline stage beneath it. The row's age gives way to rename and
 * delete buttons on hover or focus. The active row steps up one tone; there is
 * no border, marker, or divider.
 */
export function ThreadRow({
  isActive,
  onDelete,
  onSelect,
  onStartRename,
  rename,
  thread,
}: ThreadRowProps) {
  const hasActiveWork = threadHasActiveWork(thread)

  return (
    <li
      className={cn(
        "group/thread relative rounded-field transition-colors",
        isActive ? "bg-accent" : "hover:bg-secondary"
      )}
    >
      {rename ? (
        <ThreadRenameForm rename={rename} thread={thread} />
      ) : (
        <>
          <button
            aria-current={isActive ? "true" : undefined}
            className="flex w-full items-center gap-2.5 rounded-field p-2.5 text-left focus-ring"
            onClick={() => onSelect(thread.id)}
            type="button"
          >
            <ThreadThumbnail thread={thread} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-sidebar-foreground">
                {thread.title}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {hasActiveWork ? <Spinner size="xs" /> : null}
                <span className="truncate">{getThreadStageLabel(thread)}</span>
              </span>
            </span>
            <span className="mt-0.5 shrink-0 self-start text-xs text-muted-foreground tabular-nums group-focus-within/thread:invisible group-hover/thread:invisible pointer-coarse:invisible">
              {formatRelativeTime(thread.updatedAt)}
            </span>
          </button>

          <div className="absolute top-2 right-2.5 flex items-center gap-0.5 opacity-0 transition-opacity group-focus-within/thread:opacity-100 group-hover/thread:opacity-100 pointer-coarse:opacity-100">
            <Button
              aria-label={`Rename thread ${thread.title}`}
              onClick={() => onStartRename(thread)}
              size="icon-xs"
              variant="ghost"
            >
              <RenameIcon aria-hidden="true" />
            </Button>
            <Button
              aria-label={`Delete thread ${thread.title}`}
              className="hover:bg-destructive/10 hover:text-destructive"
              onClick={() => onDelete(thread.id)}
              size="icon-xs"
              variant="ghost"
            >
              <DeleteIcon aria-hidden="true" />
            </Button>
          </div>
        </>
      )}
    </li>
  )
}

/** Placeholder row shown while IndexedDB is still loading. Fixed widths keep SSR and client output identical. */
export function ThreadRowSkeleton({ titleWidth }: { titleWidth: string }) {
  return (
    <li
      aria-hidden="true"
      className="relative flex items-center gap-2.5 overflow-hidden rounded-field p-2.5"
    >
      <span className="h-9 w-7 shrink-0 rounded-inset bg-secondary" />
      <span className="flex-1 space-y-2">
        <span
          className="block h-3 rounded-full bg-secondary"
          style={{ width: titleWidth }}
        />
        <span className="block h-3 w-1/3 rounded-full bg-secondary" />
      </span>
      <span className="canvas-shimmer-sweep" />
    </li>
  )
}

/** Props for {@link ThreadRenameForm}. */
interface ThreadRenameFormProps {
  rename: ThreadRename
  thread: CastingThread
}

/** Inline title editor that replaces a row's contents while renaming. */
function ThreadRenameForm({ rename, thread }: ThreadRenameFormProps) {
  const inputId = `rename-thread-${thread.id}`

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    const nextFocusTarget = event.relatedTarget
    // Cancel discards the edit itself; committing here first would save the
    // in-progress title a moment before Cancel throws it away.
    if (
      nextFocusTarget instanceof HTMLElement &&
      nextFocusTarget.hasAttribute(CANCEL_BUTTON_MARKER)
    ) {
      return
    }
    rename.onCommit()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault()
      rename.onCommit()
    }
  }

  return (
    <div className="flex items-center gap-2.5 p-2.5">
      <ThreadThumbnail thread={thread} />
      <label className="sr-only" htmlFor={inputId}>
        Rename thread {thread.title}
      </label>
      <Input
        autoFocus
        className="h-8 flex-1 bg-raised"
        id={inputId}
        maxLength={80}
        onBlur={handleBlur}
        onChange={(event) => rename.onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        type="text"
        value={rename.title}
      />
      <div className="flex shrink-0 items-center gap-0.5">
        <Button
          aria-label={`Save title for ${thread.title}`}
          onClick={rename.onCommit}
          size="icon-xs"
        >
          <CheckIcon aria-hidden="true" />
        </Button>
        <Button
          aria-label={`Cancel renaming ${thread.title}`}
          onClick={rename.onCancel}
          size="icon-xs"
          variant="ghost"
          {...{ [CANCEL_BUTTON_MARKER]: "true" }}
        >
          <CloseIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}

/** Portrait preview, or the title's initial on a tonal tile when the thread has no imagery yet. */
function ThreadThumbnail({ thread }: { thread: CastingThread }) {
  const thumbnail = getThreadPreviewThumbnail(thread)

  return (
    <span className="relative flex h-9 w-7 shrink-0 items-center justify-center overflow-hidden rounded-inset bg-secondary text-xs text-muted-foreground">
      {thumbnail ? (
        <Image
          alt=""
          className="size-full object-cover"
          height={80}
          src={thumbnail}
          sizes="28px"
          unoptimized={thumbnail.startsWith("data:")}
          width={64}
        />
      ) : (
        <span aria-hidden="true">{thread.title.trim().charAt(0)}</span>
      )}
    </span>
  )
}
