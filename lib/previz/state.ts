import type { PrevizState } from "@/lib/pipeline/types"
import { normalizePrevizLayout } from "@/lib/previz/layout"

const INTERRUPTED_MESSAGE = "Interrupted before it finished. Build previz again."

/**
 * A build cannot outlive its page or its thread, so any state still marked as
 * generating when a thread is loaded has no run behind it. It becomes an error
 * that keeps every mesh already built.
 */
export function interruptPreviz(
  previz: PrevizState | null | undefined
): PrevizState | null {
  if (!previz) return null
  return {
    ...previz,
    assets: previz.assets.map((asset) =>
      asset.status === "generating"
        ? { ...asset, error: INTERRUPTED_MESSAGE, status: "error" }
        : asset
    ),
    edits: previz.edits ?? {},
    layout: normalizePrevizLayout(previz.layout),
    error: previz.status === "generating" ? INTERRUPTED_MESSAGE : previz.error,
    status: previz.status === "generating" ? "error" : previz.status,
    useInBursts: previz.useInBursts ?? true,
  }
}
