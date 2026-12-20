"use client"

import { useAtomValue } from "jotai"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInput,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import {
  activeThreadIdAtom,
  isThreadsHydratedAtom,
  threadsListAtom,
} from "@/lib/atoms"
import { AddIcon, SearchIcon } from "@/lib/icons"
import type { CastingThread } from "@/lib/storage"

import { ThreadRow, ThreadRowSkeleton } from "./thread-row"
import { groupThreadsByRecency, matchesSearchQuery } from "./thread-summary"

const SKELETON_TITLE_WIDTHS = ["72%", "56%", "64%"] as const

/** Props for {@link ThreadsSidebarRoot}. */
export interface ThreadsSidebarRootProps {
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
 * Collapsible sidebar listing the IndexedDB generation history: a quiet search
 * field above threads grouped by how recently they changed. Owns the search and
 * rename state, so callers render this one root.
 */
function ThreadsSidebarRoot({
  onCreateThread,
  onDeleteThread,
  onRenameThread,
  onSelectThread,
}: ThreadsSidebarRootProps) {
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const isHydrated = useAtomValue(isThreadsHydratedAtom)
  const threads = useAtomValue(threadsListAtom)
  const { isMobile, open, openMobile, setOpenMobile } = useSidebar()
  const [searchQuery, setSearchQuery] = useState("")
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState("")

  const trimmedQuery = searchQuery.trim()
  const isOpen = isMobile ? openMobile : open
  const groups = isOpen
    ? groupThreadsByRecency(
        threads.filter((thread) => matchesSearchQuery(thread, trimmedQuery))
      )
    : []

  function closeMobileSidebar() {
    if (isMobile) setOpenMobile(false)
  }

  function cancelRename() {
    setEditingThreadId(null)
    setEditingTitle("")
  }

  function commitRename(threadId: string) {
    if (editingThreadId !== threadId) return
    onRenameThread(threadId, editingTitle)
    cancelRename()
  }

  function startRename(thread: CastingThread) {
    setEditingThreadId(thread.id)
    setEditingTitle(thread.title)
  }

  return (
    <Sidebar
      aria-label="Generation history threads"
      collapsible="offcanvas"
      overlay
      variant="floating"
    >
      <SidebarHeader className="gap-2.5 p-2.5 pb-0">
        <div className="flex items-center justify-between gap-3 pl-2.5">
          <h2 className="flex items-baseline gap-2 text-xs font-medium text-foreground">
            Threads
            {isHydrated && (
              <span className="font-normal text-muted-foreground tabular-nums">
                {threads.length}
              </span>
            )}
          </h2>
          <Button
            aria-label="New thread"
            onClick={() => {
              onCreateThread()
              closeMobileSidebar()
            }}
            size="icon-sm"
            title="New thread"
          >
            <AddIcon aria-hidden="true" />
          </Button>
        </div>

        <div className="relative">
          <label className="sr-only" htmlFor="sidebar-thread-search">
            Search threads
          </label>
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <SidebarInput
            className="pl-9"
            id="sidebar-thread-search"
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search threads"
            type="search"
            value={searchQuery}
          />
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-0 px-2.5 pb-2.5">
        {!isOpen ? null : !isHydrated ? (
          <ul className="mt-2.5 flex flex-col gap-0.5">
            {SKELETON_TITLE_WIDTHS.map((width) => (
              <ThreadRowSkeleton key={width} titleWidth={width} />
            ))}
          </ul>
        ) : groups.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted-foreground">
            No threads match “{trimmedQuery}”.
          </p>
        ) : (
          groups.map((group) => (
            <section aria-label={group.label} key={group.label}>
              <h3 className="px-2.5 pt-2.5 pb-1.5 text-xs text-muted-foreground">
                {group.label}
              </h3>
              <ul className="flex flex-col gap-0.5">
                {group.threads.map((thread) => (
                  <ThreadRow
                    isActive={thread.id === activeThreadId}
                    key={thread.id}
                    onDelete={onDeleteThread}
                    onSelect={(threadId) => {
                      onSelectThread(threadId)
                      closeMobileSidebar()
                    }}
                    onStartRename={startRename}
                    rename={
                      thread.id === editingThreadId
                        ? {
                            onCancel: cancelRename,
                            onChange: setEditingTitle,
                            onCommit: () => commitRename(thread.id),
                            title: editingTitle,
                          }
                        : null
                    }
                    thread={thread}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  )
}

/** Compound component namespace for the IndexedDB generation-history sidebar. */
export const ThreadsSidebar = {
  Root: ThreadsSidebarRoot,
} as const
