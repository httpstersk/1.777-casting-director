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
import { type KeyboardEvent, useMemo, useState } from "react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInput,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar"
import { collectThreadMediaUrls, type CastingThread } from "@/lib/storage"
import { cn } from "@/lib/utils"

/** Props for {@link StudioThreadsSidebar}. */
export interface StudioThreadsSidebarProps {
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

interface StudioThreadsSidebarItemProps {
  editingTitle: string
  isActive: boolean
  isEditing: boolean
  onCancelEditing: () => void
  onCommitEditing: (threadId: string) => void
  onDeleteThread: (threadId: string) => void
  onEditingTitleChange: (value: string) => void
  onSelectThread: (threadId: string) => void
  onStartEditing: (thread: CastingThread) => void
  thread: CastingThread
}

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
      dotClass: "bg-foreground",
      label: `05 · ${completedBursts} burst${completedBursts === 1 ? "" : "s"}`,
    }
  }

  const sheetCount = Object.keys(thread.characterSheets).length
  const selectedCount = thread.selectedVariantNumbers.length

  if (thread.sceneStillImage || thread.sceneBrief.trim()) {
    return {
      dotClass: "bg-signal",
      label: `04 · Scene staged · ${selectedCount} cast`,
    }
  }

  if (sheetCount > 0 || selectedCount > 0) {
    return {
      dotClass: "bg-signal",
      label: `03 · ${selectedCount} cast${sheetCount > 0 ? ` · ${sheetCount} sheet${sheetCount === 1 ? "" : "s"}` : ""}`,
    }
  }

  const variantCount =
    thread.castingRun?.variants.filter(
      (v) => v.status === "ready" && Boolean(v.imageUrl)
    ).length ?? 0

  if (variantCount > 0) {
    return {
      dotClass: "bg-signal",
      label: `02 · ${variantCount} variants`,
    }
  }

  if (thread.selfieImage) {
    return {
      dotClass: "bg-muted-foreground",
      label: "01 · Reference",
    }
  }

  return {
    dotClass: "bg-muted-foreground/35",
    label: "01 · Empty",
  }
}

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

function ThreadThumbnail({ thumbnail }: { thumbnail: string | null }) {
  return (
    <div className="relative size-9 shrink-0 overflow-hidden rounded-sm border border-border bg-secondary">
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
        <div className="flex size-full items-center justify-center font-mono text-[10px] text-muted-foreground">
          —
        </div>
      )}
    </div>
  )
}

function StudioThreadsSidebarItem({
  editingTitle,
  isActive,
  isEditing,
  onCancelEditing,
  onCommitEditing,
  onDeleteThread,
  onEditingTitleChange,
  onSelectThread,
  onStartEditing,
  thread,
}: StudioThreadsSidebarItemProps) {
  const thumbnail = getThreadPreviewThumbnail(thread)
  const stageSummary = getThreadStageSummary(thread)

  function handleEditKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault()
      onCommitEditing(thread.id)
    } else if (event.key === "Escape") {
      event.preventDefault()
      onCancelEditing()
    }
  }

  return (
    <SidebarMenuItem>
      <div
        className={cn(
          "group/thread relative flex items-center gap-2.5 rounded-md border p-2 transition-colors",
          isActive
            ? "border-border bg-card text-foreground"
            : "border-transparent bg-transparent text-sidebar-foreground/85 hover:bg-secondary/60"
        )}
      >
        {isEditing ? (
          <div className="flex min-w-0 flex-1 items-center gap-2.5 pr-12">
            <ThreadThumbnail thumbnail={thumbnail} />
            <div className="min-w-0 flex-1 space-y-1">
              <label className="sr-only" htmlFor={`rename-thread-${thread.id}`}>
                Rename thread {thread.title}
              </label>
              <input
                autoFocus
                className="h-6 w-full rounded-sm border border-foreground bg-background px-1.5 text-xs text-foreground outline-none"
                id={`rename-thread-${thread.id}`}
                maxLength={80}
                onBlur={() => onCommitEditing(thread.id)}
                onChange={(event) => onEditingTitleChange(event.target.value)}
                onKeyDown={handleEditKeyDown}
                type="text"
                value={editingTitle}
              />
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    stageSummary.dotClass
                  )}
                />
                <span className="truncate">{stageSummary.label}</span>
              </div>
            </div>
          </div>
        ) : (
          <button
            aria-current={isActive ? "true" : undefined}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            onClick={() => onSelectThread(thread.id)}
            type="button"
          >
            <ThreadThumbnail thumbnail={thumbnail} />
            <div className="min-w-0 flex-1 space-y-0.5 pr-10">
              <p className="truncate text-xs font-medium text-sidebar-foreground">
                {thread.title}
              </p>
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    stageSummary.dotClass
                  )}
                />
                <span className="truncate">{stageSummary.label}</span>
                <span>·</span>
                <span className="shrink-0">
                  {formatRelativeTime(thread.updatedAt)}
                </span>
              </div>
            </div>
          </button>
        )}

        <div
          className={cn(
            "absolute top-2 right-2 flex items-center gap-0.5 transition-opacity",
            isEditing
              ? "opacity-100"
              : "opacity-0 group-focus-within/thread:opacity-100 group-hover/thread:opacity-100"
          )}
        >
          {isEditing ? (
            <>
              <button
                aria-label={`Save title for ${thread.title}`}
                className="flex size-6 items-center justify-center rounded-sm text-foreground hover:bg-secondary"
                onMouseDown={(event) => {
                  event.preventDefault()
                  onCommitEditing(thread.id)
                }}
                type="button"
              >
                <Check aria-hidden="true" className="size-3.5" />
              </button>
              <button
                aria-label={`Cancel renaming ${thread.title}`}
                className="flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
                onMouseDown={(event) => {
                  event.preventDefault()
                  onCancelEditing()
                }}
                type="button"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                aria-label={`Rename thread ${thread.title}`}
                className="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                onClick={() => onStartEditing(thread)}
                type="button"
              >
                <PencilSimple aria-hidden="true" className="size-3.5" />
              </button>
              <button
                aria-label={`Delete thread ${thread.title}`}
                className="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                onClick={() => onDeleteThread(thread.id)}
                type="button"
              >
                <Trash aria-hidden="true" className="size-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </SidebarMenuItem>
  )
}

/**
 * Collapsible shadcn Sidebar displaying IndexedDB generation history threads
 * with thumbnail previews, stage badges, search filtering, inline renaming,
 * and local filesystem media cleanup on deletion.
 */
export function StudioThreadsSidebar({
  activeThreadId,
  isHydrated,
  onCreateThread,
  onDeleteThread,
  onRenameThread,
  onSelectThread,
  threads,
}: StudioThreadsSidebarProps) {
  const { isMobile, setOpenMobile } = useSidebar()
  const [searchQuery, setSearchQuery] = useState("")
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState("")

  const filteredThreads = useMemo(() => {
    const trimmed = searchQuery.trim()
    return threads.filter((thread) => matchesSearchQuery(thread, trimmed))
  }, [searchQuery, threads])

  const totalLocalMediaCount = useMemo(() => {
    const allUrls = new Set(
      threads.flatMap((thread) => collectThreadMediaUrls(thread))
    )
    return allUrls.size
  }, [threads])

  function startEditing(thread: CastingThread) {
    setEditingThreadId(thread.id)
    setEditingTitle(thread.title)
  }

  function commitEditing(threadId: string) {
    if (editingThreadId !== threadId) return
    onRenameThread(threadId, editingTitle)
    setEditingThreadId(null)
    setEditingTitle("")
  }

  function cancelEditing() {
    setEditingThreadId(null)
    setEditingTitle("")
  }

  function handleSelectThreadItem(threadId: string) {
    onSelectThread(threadId)
    if (isMobile) {
      setOpenMobile(false)
    }
  }

  function handleCreateThreadClick() {
    onCreateThread()
    if (isMobile) {
      setOpenMobile(false)
    }
  }

  return (
    <Sidebar
      aria-label="Generation history threads"
      className="border-r border-sidebar-border"
      collapsible="offcanvas"
      variant="sidebar"
    >
      <SidebarHeader className="gap-2.5 p-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-medium text-sidebar-foreground">
            Threads
          </span>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {threads.length}
          </span>
        </div>

        <button
          className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-foreground px-3 text-xs font-medium text-background transition-colors hover:bg-foreground/85"
          onClick={handleCreateThreadClick}
          type="button"
        >
          <Plus aria-hidden="true" className="size-3.5" />
          <span>New thread</span>
        </button>

        <div className="relative">
          <label className="sr-only" htmlFor="sidebar-thread-search">
            Filter generation threads
          </label>
          <MagnifyingGlass
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <SidebarInput
            className="h-8 rounded-md border-border bg-card pl-8 text-xs"
            id="sidebar-thread-search"
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Filter threads..."
            type="search"
            value={searchQuery}
          />
        </div>
      </SidebarHeader>

      <SidebarSeparator />

      <SidebarContent className="px-1.5 py-2">
        <SidebarGroup className="p-1">
          <SidebarGroupContent>
            {!isHydrated ? (
              <div className="space-y-1.5 px-1 py-1">
                <SidebarMenuSkeleton showIcon />
                <SidebarMenuSkeleton showIcon />
                <SidebarMenuSkeleton showIcon />
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="rounded-md border border-dashed border-sidebar-border px-3 py-6 text-center">
                <p className="text-xs text-muted-foreground">
                  No matching threads.
                </p>
              </div>
            ) : (
              <SidebarMenu className="gap-1">
                {filteredThreads.map((thread) => (
                  <StudioThreadsSidebarItem
                    editingTitle={editingTitle}
                    isActive={thread.id === activeThreadId}
                    isEditing={thread.id === editingThreadId}
                    key={thread.id}
                    onCancelEditing={cancelEditing}
                    onCommitEditing={commitEditing}
                    onDeleteThread={onDeleteThread}
                    onEditingTitleChange={setEditingTitle}
                    onSelectThread={handleSelectThreadItem}
                    onStartEditing={startEditing}
                    thread={thread}
                  />
                ))}
              </SidebarMenu>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarSeparator />

      <SidebarFooter className="px-4 py-3">
        <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
          <span>{threads.length} saved</span>
          <span>{totalLocalMediaCount} files</span>
        </div>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
