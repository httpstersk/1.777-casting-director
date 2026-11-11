import type {
  PrevizCamera,
  PrevizEdit,
  PrevizSetPiece,
  PrevizState,
} from "@/lib/pipeline/types"

/** Most steps kept to undo. */
const HISTORY_LIMIT = 100

/** Everything an edit of the world can change. */
export interface PrevizWorldSnapshot {
  addedSetPieces: PrevizSetPiece[]
  blockingCamera: PrevizCamera | null
  edits: Record<string, PrevizEdit>
  hiddenIds: string[]
  removedIds: string[]
}

/** Undo and redo stacks for one thread's world. */
export interface PrevizHistory {
  future: PrevizWorldSnapshot[]
  past: PrevizWorldSnapshot[]
  threadId: string
}

export function emptyHistory(threadId: string): PrevizHistory {
  return { future: [], past: [], threadId }
}

/** The history for `threadId`; a history left over from another thread counts as empty. */
export function historyFor(
  history: PrevizHistory,
  threadId: string
): PrevizHistory {
  return history.threadId === threadId ? history : emptyHistory(threadId)
}

export function snapshotWorld(previz: PrevizState): PrevizWorldSnapshot {
  return {
    addedSetPieces: previz.addedSetPieces,
    blockingCamera: previz.blockingCamera,
    edits: previz.edits,
    hiddenIds: previz.hiddenIds,
    removedIds: previz.removedIds,
  }
}

/** Records `before` as the state to return to, and drops any redo. */
export function recordHistory(
  history: PrevizHistory,
  before: PrevizWorldSnapshot
): PrevizHistory {
  return {
    ...history,
    future: [],
    past: [...history.past, before].slice(-HISTORY_LIMIT),
  }
}

/** Steps back, keeping `current` for redo. `null` when there is nothing to undo. */
export function stepBack(
  history: PrevizHistory,
  current: PrevizWorldSnapshot
): { history: PrevizHistory; snapshot: PrevizWorldSnapshot } | null {
  const snapshot = history.past.at(-1)
  if (!snapshot) return null
  return {
    history: {
      ...history,
      future: [...history.future, current],
      past: history.past.slice(0, -1),
    },
    snapshot,
  }
}

/** Steps forward, keeping `current` for undo. `null` when there is nothing to redo. */
export function stepForward(
  history: PrevizHistory,
  current: PrevizWorldSnapshot
): { history: PrevizHistory; snapshot: PrevizWorldSnapshot } | null {
  const snapshot = history.future.at(-1)
  if (!snapshot) return null
  return {
    history: {
      ...history,
      future: history.future.slice(0, -1),
      past: [...history.past, current],
    },
    snapshot,
  }
}
