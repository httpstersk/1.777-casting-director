import type { AssetStatus } from "@/lib/pipeline/types"

/** The visual state of a generated tile (portrait, clip, or draft). */
export type TileStatus = "directing" | "error" | "generating" | "idle" | "ready"

/**
 * Resolves a tile's visual state. Precedence: a finished asset beats one that
 * is generating, which beats the run's pre-plan phase, which beats an error
 * (the tile's own, or the run's when no tile exists yet). A stale asset status
 * therefore never flashes over the live run state.
 */
export function resolveTileStatus(options: {
  asset: { status: AssetStatus } | null | undefined
  isPrePlan: boolean
  isReady: boolean
  /** A run-level error, shown on a tile only when the run produced no tile for it. */
  runError?: boolean
}): TileStatus {
  const { asset, isPrePlan, isReady, runError = false } = options
  if (isReady) return "ready"
  if (asset?.status === "generating") return "generating"
  if (isPrePlan) return "directing"
  if (asset?.status === "error") return "error"
  if (!asset && runError) return "error"
  return "idle"
}

/** True while a tile shows a spinner (the run is planning, or the tile is generating). */
export function isTileBusy(status: string): boolean {
  return status === "directing" || status === "generating"
}
