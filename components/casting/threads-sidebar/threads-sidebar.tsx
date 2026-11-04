"use client"

import {
  Check,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Trash,
  X,
} from "@phosphor-icons/react"
import Image from "next/image"
import {
  createContext,
  type FocusEvent,
  type KeyboardEvent,
  useContext,
  useMemo,
  useState,
} from "react"

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInput,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import type { CastingThread } from "@/lib/storage"
import { cn } from "@/lib/utils"

/**
 * Marks the rename-cancel button so the title input's `onBlur` handler can
 * tell "focus is leaving toward Cancel" apart from "focus is leaving
 * anywhere else" and skip its auto-commit accordingly (see
 * {@link ThreadsSidebarItemRenameForm}).
 */
const CANCEL_BUTTON_MARKER = "data-threads-sidebar-cancel-button"

/** Shared per-render state and callbacks every `ThreadsSidebar.Item` and its children need. */
interface ThreadsSidebarContextValue {
  activeThreadId: string
  editingThreadId: string | null
  editingTitle: string
  onCancelEditing: () => void
  onCommitEditing: (threadId: string) => void
  onDeleteThread: (threadId: string) => void
  onEditingTitleChange: (value: string) => void
  onSelectThread: (threadId: string) => void
  onStartEditing: (thread: CastingThread) => void
}

const ThreadsSidebarContext = createContext<ThreadsSidebarContextValue | null>(
  null
)

/** Reads the shared {@link ThreadsSidebarContextValue}; throws outside `ThreadsSidebar.Root`. */
function useThreadsSidebarContext(): ThreadsSidebarContextValue {
  const context = useContext(ThreadsSidebarContext)
  if (!context) {
    throw new Error(
      "ThreadsSidebar parts must be rendered inside ThreadsSidebar.Root"
    )
  }
  return context
}

/** Formats a millisecond timestamp as a compact relative age (e.g. `"5m"`, `"3d"`). */
function formatRelativeTime(timestamp: number): string {
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSeconds < 45) return "Now"
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes}m`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}d`
  const diffMonths = Math.floor(diffDays / 30)
  return `${diffMonths}mo`
}

/** Picks the best available preview image for a thread's sidebar thumbnail. */
function getThreadPreviewThumbnail(thread: CastingThread): string | null {
  if (thread.castingRun && thread.selectedVariantNumbers.length > 0) {
    const firstSelected = thread.castingRun.variants.find(
      (v) =>
        v.variantNumber === thread.selectedVariantNumbers[0] &&
        v.status === "ready" &&
        Boolean(v.imageUrl)
    )
    if (firstSelected?.imageUrl) return firstSelected.imageUrl
  }

  const firstReadyVariant = thread.castingRun?.variants.find(
    (v) => v.status === "ready" && Boolean(v.imageUrl)
  )
  if (firstReadyVariant?.imageUrl) return firstReadyVariant.imageUrl

  if (thread.selfieImage) return thread.selfieImage
  if (thread.sceneStillImage) return thread.sceneStillImage

  return null
}

/** Derives the one-line pipeline stage label and status-dot color shown under a thread title. */
function getThreadStageSummary(thread: CastingThread): {
  dotClass: string
  label: string
} {
  const completedBursts =
    thread.burstRun?.bursts.filter(
      (b) => b.status === "ready" && Boolean(b.videoUrl)
    ).length ?? 0

  if (completedBursts > 0) {
    return {
      dotClass: "bg-signal",
      label: `${completedBursts} burst${completedBursts === 1 ? "" : "s"}`,
    }
  }

  const sheetCount = Object.keys(thread.characterSheets).length
  const selectedCount = thread.selectedVariantNumbers.length

  if (thread.sceneStillImage || thread.sceneBrief.trim()) {
    return { dotClass: "bg-signal", label: "Scene" }
  }

  if (sheetCount > 0 || selectedCount > 0) {
    return { dotClass: "bg-signal", label: `${selectedCount} selected` }
  }

  const variantCount =
    thread.castingRun?.variants.filter(
      (v) => v.status === "ready" && Boolean(v.imageUrl)
    ).length ?? 0

  if (variantCount > 0) {
    return { dotClass: "bg-signal", label: "Casting" }
  }

  if (thread.selfieImage) {
    return { dotClass: "bg-muted-foreground", label: "Reference" }
  }

  return { dotClass: "bg-muted-foreground/35", label: "Draft" }
}

/** Whether a thread matches a (already-lowercased, already-trimmed) sidebar search query. */
function matchesSearchQuery(thread: CastingThread, query: string): boolean {
  if (!query) return true
  const normalized = query.toLowerCase()
  if (thread.title.toLowerCase().includes(normalized)) return true
  if (thread.steeringNotes.toLowerCase().includes(normalized)) return true
  if (thread.sceneBrief.toLowerCase().includes(normalized)) return true
  if (thread.castingRun?.coherenceNote?.toLowerCase().includes(normalized)) {
    return true
  }
  return Boolean(
    thread.castingRun?.variants.some((v) =>
      v.label.toLowerCase().includes(normalized)
    )
  )
}

/** Props for {@link ThreadsSidebarContent}. */
interface ThreadsSidebarContentProps {
  /** Whether IndexedDB has completed initial client hydration. */
  isHydrated: boolean
  /** Threads already filtered by the active search query. */
  threads: readonly CastingThread[]
}

/** Scrollable list area: hydration skeleton, empty state, or the thread menu. */
function ThreadsSidebarContent({
  isHydrated,
  threads,
}: ThreadsSidebarContentProps) {
  return (
    <SidebarContent className="px-2 py-1.5">
      <SidebarGroup className="p-1">
        <SidebarGroupContent>
          {!isHydrated ? (
            <div className="space-y-1.5 px-1 py-1">
              <SidebarMenuSkeleton showIcon />
              <SidebarMenuSkeleton showIcon />
              <SidebarMenuSkeleton showIcon />
            </div>
          ) : threads.length === 0 ? (
            <div className="rounded-2xl px-3 py-8 text-center">
              <p className="text-xs text-muted-foreground">
                No matching threads.
              </p>
            </div>
          ) : (
            <SidebarMenu className="gap-1">
              {threads.map((thread) => (
                <ThreadsSidebarItem key={thread.id} thread={thread} />
              ))}
            </SidebarMenu>
          )}
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>
  )
}

/** Props for {@link ThreadsSidebarHeader}. */
interface ThreadsSidebarHeaderProps {
  /** Callback to create and switch to a new casting thread. */
  onCreateThread: () => void
  /** Callback fired as the search field changes. */
  onSearchQueryChange: (value: string) => void
  /** Current search field value. */
  searchQuery: string
}

/** Sticky top area: "New thread" button and the search field. */
function ThreadsSidebarHeader({
  onCreateThread,
  onSearchQueryChange,
  searchQuery,
}: ThreadsSidebarHeaderProps) {
  return (
    <SidebarHeader className="gap-2.5 p-3.5 pb-2">
      <ThreadsSidebarNewButton onCreateThread={onCreateThread} />
      <ThreadsSidebarSearch
        onSearchQueryChange={onSearchQueryChange}
        searchQuery={searchQuery}
      />
    </SidebarHeader>
  )
}

/** Props for {@link ThreadsSidebarItem}. */
interface ThreadsSidebarItemProps {
  thread: CastingThread
}

/** One row in the thread list: either the rename form or the read-only view, plus its actions. */
function ThreadsSidebarItem({ thread }: ThreadsSidebarItemProps) {
  const { activeThreadId, editingThreadId } = useThreadsSidebarContext()
  const isActive = thread.id === activeThreadId
  const isEditing = thread.id === editingThreadId

  return (
    <SidebarMenuItem>
      <div
        className={cn(
          "group/thread relative flex items-center gap-2.5 rounded-2xl p-2 transition-colors",
          isActive
            ? "bg-foreground/9 text-foreground"
            : "bg-transparent text-sidebar-foreground/85 hover:bg-foreground/5"
        )}
      >
        {isEditing ? (
          <ThreadsSidebarItemRenameForm thread={thread} />
        ) : (
          <ThreadsSidebarItemView isActive={isActive} thread={thread} />
        )}
        <ThreadsSidebarItemActions isEditing={isEditing} thread={thread} />
      </div>
    </SidebarMenuItem>
  )
}

/** Props for {@link ThreadsSidebarItemActions}. */
interface ThreadsSidebarItemActionsProps {
  isEditing: boolean
  thread: CastingThread
}

/** Hover-revealed action cluster: Save/Cancel while editing, Rename/Delete otherwise. */
function ThreadsSidebarItemActions({
  isEditing,
  thread,
}: ThreadsSidebarItemActionsProps) {
  const { onCancelEditing, onCommitEditing, onDeleteThread, onStartEditing } =
    useThreadsSidebarContext()

  return (
    <div
      className={cn(
        "absolute top-2.5 right-2 flex items-center gap-0.5 transition-opacity",
        isEditing
          ? "opacity-100"
          : "opacity-0 group-focus-within/thread:opacity-100 group-hover/thread:opacity-100"
      )}
    >
      {isEditing ? (
        <>
          <button
            aria-label={`Save title for ${thread.title}`}
            className="flex size-6 items-center justify-center rounded-full text-foreground hover:bg-foreground/10"
            onClick={() => onCommitEditing(thread.id)}
            type="button"
          >
            <Check aria-hidden="true" className="size-3.5" />
          </button>
          <button
            aria-label={`Cancel renaming ${thread.title}`}
            className="flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
            onClick={onCancelEditing}
            type="button"
            {...{ [CANCEL_BUTTON_MARKER]: "true" }}
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </>
      ) : (
        <>
          <button
            aria-label={`Rename thread ${thread.title}`}
            className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
            onClick={() => onStartEditing(thread)}
            type="button"
          >
            <PencilSimple aria-hidden="true" className="size-3.5" />
          </button>
          <button
            aria-label={`Delete thread ${thread.title}`}
            className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
            onClick={() => onDeleteThread(thread.id)}
            type="button"
          >
            <Trash aria-hidden="true" className="size-3.5" />
          </button>
        </>
      )}
    </div>
  )
}

/** Props for {@link ThreadsSidebarItemRenameForm}. */
interface ThreadsSidebarItemRenameFormProps {
  thread: CastingThread
}

/** Inline title editor shown instead of {@link ThreadsSidebarItemView} while renaming. */
function ThreadsSidebarItemRenameForm({
  thread,
}: ThreadsSidebarItemRenameFormProps) {
  const { editingTitle, onCommitEditing, onEditingTitleChange } =
    useThreadsSidebarContext()

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    const nextFocusTarget = event.relatedTarget
    // The Cancel button discards the edit itself; committing here first
    // (whether the user clicked or Tab-key'd their way to it) would save
    // the in-progress title a moment before Cancel discards it, so skip.
    if (
      nextFocusTarget instanceof HTMLElement &&
      nextFocusTarget.hasAttribute(CANCEL_BUTTON_MARKER)
    ) {
      return
    }
    onCommitEditing(thread.id)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault()
      onCommitEditing(thread.id)
    }
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5 pr-12">
      <ThreadsSidebarThumbnail thumbnail={getThreadPreviewThumbnail(thread)} />
      <div className="min-w-0 flex-1 space-y-1">
        <label className="sr-only" htmlFor={`rename-thread-${thread.id}`}>
          Rename thread {thread.title}
        </label>
        <input
          autoFocus
          className="h-6 w-full rounded-lg bg-background px-2 text-xs text-foreground ring-1 ring-ring outline-none"
          id={`rename-thread-${thread.id}`}
          maxLength={80}
          onBlur={handleBlur}
          onChange={(event) => onEditingTitleChange(event.target.value)}
          onKeyDown={handleKeyDown}
          type="text"
          value={editingTitle}
        />
        <ThreadsSidebarStageMeta showTimestamp={false} thread={thread} />
      </div>
    </div>
  )
}

/** Props for {@link ThreadsSidebarItemView}. */
interface ThreadsSidebarItemViewProps {
  isActive: boolean
  thread: CastingThread
}

/** Read-only thumbnail + title + stage row, clickable to switch the active thread. */
function ThreadsSidebarItemView({
  isActive,
  thread,
}: ThreadsSidebarItemViewProps) {
  const { onSelectThread } = useThreadsSidebarContext()

  return (
    <button
      aria-current={isActive ? "true" : undefined}
      className="flex min-w-0 flex-1 items-center gap-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
      onClick={() => onSelectThread(thread.id)}
      type="button"
    >
      <ThreadsSidebarThumbnail thumbnail={getThreadPreviewThumbnail(thread)} />
      <div className="min-w-0 flex-1 space-y-0.5 pr-10">
        <p className="truncate text-xs font-medium tracking-tight text-sidebar-foreground">
          {thread.title}
        </p>
        <ThreadsSidebarStageMeta showTimestamp thread={thread} />
      </div>
    </button>
  )
}

/** Props for {@link ThreadsSidebarNewButton}. */
interface ThreadsSidebarNewButtonProps {
  onCreateThread: () => void
}

/** Full-width pill button that starts a new casting thread. */
function ThreadsSidebarNewButton({
  onCreateThread,
}: ThreadsSidebarNewButtonProps) {
  return (
    <button
      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-foreground px-3 text-xs font-medium text-background transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.98]"
      onClick={onCreateThread}
      type="button"
    >
      <Plus aria-hidden="true" className="size-3.5" />
      <span>New thread</span>
    </button>
  )
}

/** Props for {@link ThreadsSidebarRoot}. */
export interface ThreadsSidebarRootProps {
  /** Currently active thread ID. */
  activeThreadId: string
  /** Whether IndexedDB has completed initial client hydration. */
  isHydrated: boolean
  /** Ordered list of all saved threads from IndexedDB. */
  threads: readonly CastingThread[]
  /** Callback to create and switch to a new casting thread. */
  onCreateThread: () => void
  /** Callback to delete a thread and its orphaned local filesystem media. */
  onDeleteThread: (threadId: string) => void
  /** Callback to rename a thread in IndexedDB. */
  onRenameThread: (threadId: string, nextTitle: string) => void
  /** Callback to switch the active workspace to a selected thread. */
  onSelectThread: (threadId: string) => void
}

/**
 * Collapsible shadcn Sidebar displaying IndexedDB generation history threads
 * with thumbnail previews, search filtering, inline renaming, and deletion.
 * Owns all search/editing state and provides it to the other `ThreadsSidebar`
 * parts via context, so callers render this single root rather than
 * assembling the parts themselves.
 */
function ThreadsSidebarRoot({
  activeThreadId,
  isHydrated,
  onCreateThread,
  onDeleteThread,
  onRenameThread,
  onSelectThread,
  threads,
}: ThreadsSidebarRootProps) {
  const { isMobile, setOpenMobile } = useSidebar()
  const [searchQuery, setSearchQuery] = useState("")
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState("")

  const filteredThreads = useMemo(() => {
    const trimmed = searchQuery.trim()
    return threads.filter((thread) => matchesSearchQuery(thread, trimmed))
  }, [searchQuery, threads])

  function cancelEditing() {
    setEditingThreadId(null)
    setEditingTitle("")
  }

  function commitEditing(threadId: string) {
    if (editingThreadId !== threadId) return
    onRenameThread(threadId, editingTitle)
    setEditingThreadId(null)
    setEditingTitle("")
  }

  function handleCreateThreadClick() {
    onCreateThread()
    if (isMobile) setOpenMobile(false)
  }

  function handleSelectThreadItem(threadId: string) {
    onSelectThread(threadId)
    if (isMobile) setOpenMobile(false)
  }

  function startEditing(thread: CastingThread) {
    setEditingThreadId(thread.id)
    setEditingTitle(thread.title)
  }

  const contextValue: ThreadsSidebarContextValue = {
    activeThreadId,
    editingThreadId,
    editingTitle,
    onCancelEditing: cancelEditing,
    onCommitEditing: commitEditing,
    onDeleteThread,
    onEditingTitleChange: setEditingTitle,
    onSelectThread: handleSelectThreadItem,
    onStartEditing: startEditing,
  }

  return (
    <Sidebar
      aria-label="Generation history threads"
      className="border-r border-sidebar-border"
      collapsible="offcanvas"
      variant="sidebar"
    >
      <ThreadsSidebarContext.Provider value={contextValue}>
        <ThreadsSidebarHeader
          onCreateThread={handleCreateThreadClick}
          onSearchQueryChange={setSearchQuery}
          searchQuery={searchQuery}
        />
        <ThreadsSidebarContent
          isHydrated={isHydrated}
          threads={filteredThreads}
        />
      </ThreadsSidebarContext.Provider>
      <SidebarRail />
    </Sidebar>
  )
}

/** Props for {@link ThreadsSidebarSearch}. */
interface ThreadsSidebarSearchProps {
  onSearchQueryChange: (value: string) => void
  searchQuery: string
}

/** Labelled search field filtering the thread list by title, notes, brief, or variant labels. */
function ThreadsSidebarSearch({
  onSearchQueryChange,
  searchQuery,
}: ThreadsSidebarSearchProps) {
  return (
    <div className="relative">
      <label className="sr-only" htmlFor="sidebar-thread-search">
        Search threads
      </label>
      <MagnifyingGlass
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <SidebarInput
        className="h-9 rounded-full border-0 bg-foreground/6 pl-8 text-xs focus-visible:ring-2 focus-visible:ring-ring"
        id="sidebar-thread-search"
        onChange={(event) => onSearchQueryChange(event.target.value)}
        placeholder="Search…"
        type="search"
        value={searchQuery}
      />
    </div>
  )
}

/** Props for {@link ThreadsSidebarStageMeta}. */
interface ThreadsSidebarStageMetaProps {
  /** Whether to append the "· <relative time>" suffix (omitted while editing). */
  showTimestamp: boolean
  thread: CastingThread
}

/** Status dot + one-line pipeline stage label, optionally followed by a relative timestamp. */
function ThreadsSidebarStageMeta({
  showTimestamp,
  thread,
}: ThreadsSidebarStageMetaProps) {
  const stageSummary = getThreadStageSummary(thread)

  return (
    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", stageSummary.dotClass)}
      />
      <span className="truncate">{stageSummary.label}</span>
      {showTimestamp && (
        <>
          <span>·</span>
          <span className="shrink-0">
            {formatRelativeTime(thread.updatedAt)}
          </span>
        </>
      )}
    </div>
  )
}

/** Props for {@link ThreadsSidebarThumbnail}. */
interface ThreadsSidebarThumbnailProps {
  thumbnail: string | null
}

/** Small round avatar-style preview image, or a placeholder dash when none is available. */
function ThreadsSidebarThumbnail({ thumbnail }: ThreadsSidebarThumbnailProps) {
  return (
    <div className="relative size-9 shrink-0 overflow-hidden rounded-full bg-secondary">
      {thumbnail ? (
        <Image
          alt=""
          className="size-full object-cover"
          height={72}
          src={thumbnail}
          unoptimized
          width={54}
        />
      ) : (
        <div className="flex size-full items-center justify-center font-dot text-[10px] text-muted-foreground">
          —
        </div>
      )}
    </div>
  )
}

/**
 * Compound component namespace for the IndexedDB generation-history sidebar.
 * Render `ThreadsSidebar.Root` with the full prop bag; it assembles every
 * other part internally.
 */
export const ThreadsSidebar = {
  Content: ThreadsSidebarContent,
  Header: ThreadsSidebarHeader,
  Item: ThreadsSidebarItem,
  ItemActions: ThreadsSidebarItemActions,
  ItemRenameForm: ThreadsSidebarItemRenameForm,
  ItemView: ThreadsSidebarItemView,
  NewButton: ThreadsSidebarNewButton,
  Root: ThreadsSidebarRoot,
  Search: ThreadsSidebarSearch,
  StageMeta: ThreadsSidebarStageMeta,
  Thumbnail: ThreadsSidebarThumbnail,
} as const
