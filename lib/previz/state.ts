import type { PrevizEdit, PrevizState } from "@/lib/pipeline/types"
import { normalizePrevizLayout } from "@/lib/previz/layout"
import { upgradeEdit } from "@/lib/previz/transform"

const INTERRUPTED_MESSAGE = "Interrupted before it finished. Build previz again."

function upgradeEdits(
  edits: PrevizState["edits"] | undefined
): Record<string, PrevizEdit> {
  const upgraded: Record<string, PrevizEdit> = {}
  for (const [id, raw] of Object.entries(edits ?? {})) {
    const edit = upgradeEdit(raw)
    if (edit) upgraded[id] = edit
  }
  return upgraded
}

/**
 * A build cannot outlive its page or its thread, so any state still marked as
 * generating when a thread is loaded has no run behind it. It becomes an error
 * that keeps every mesh already built. Threads saved before objects could move
 * on every axis get full transforms and empty set-piece changes.
 */
export function interruptPreviz(
  previz: Partial<PrevizState> | null | undefined
): PrevizState | null {
  if (!previz) return null
  const saved = previz as PrevizState
  return {
    ...saved,
    addedSetPieces: previz.addedSetPieces ?? [],
    assets: saved.assets.map((asset) =>
      asset.status === "generating"
        ? { ...asset, error: INTERRUPTED_MESSAGE, status: "error" }
        : asset
    ),
    edits: upgradeEdits(previz.edits),
    error: saved.status === "generating" ? INTERRUPTED_MESSAGE : saved.error,
    hiddenIds: previz.hiddenIds ?? [],
    layout: normalizePrevizLayout(saved.layout),
    removedIds: previz.removedIds ?? [],
    status: saved.status === "generating" ? "error" : saved.status,
    useInBursts: previz.useInBursts ?? true,
  }
}
