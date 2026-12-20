import type { PrevizState } from "@/lib/pipeline/types"

/** Stable identity of the world inputs that change a rendered blocking frame. */
export function getPrevizSnapshotKey(
  previz: PrevizState | null | undefined,
  highFidelity: boolean
): string | null {
  if (!previz?.layout) return null
  return JSON.stringify({
    addedSetPieces: previz.addedSetPieces,
    assets: previz.assets.map((asset) => asset.modelUrl ?? ""),
    blockingCamera: previz.blockingCamera,
    edits: previz.edits,
    highFidelity,
    hiddenIds: previz.hiddenIds,
    layout: previz.layout,
    removedIds: previz.removedIds,
  })
}
