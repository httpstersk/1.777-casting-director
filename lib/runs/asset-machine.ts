import type {
  AssetStatus,
  BurstVideoResultItem,
  DirectorVideoResultItem,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"

import type { AssetLike } from "./item-updates"

/** Every asset status. */
export const ASSET_STATUSES = [
  "generating",
  "ready",
  "error",
] as const satisfies readonly AssetStatus[]

/** Which status an asset may move to next. A retry takes `error` back to `generating`. */
export const ASSET_TRANSITIONS = {
  error: ["generating"],
  generating: ["ready", "error"],
  ready: ["generating"],
} as const satisfies Record<AssetStatus, readonly AssetStatus[]>

/** True when an asset may move from `from` to `to`. */
export function canAssetTransition(from: AssetStatus, to: AssetStatus): boolean {
  return (ASSET_TRANSITIONS[from] as readonly AssetStatus[]).includes(to)
}

/** A portrait that finished and has an image to show. */
export function isVariantReady(
  variant: FaceVariantResultItem | null | undefined
): variant is FaceVariantResultItem & { imageUrl: string } {
  return variant?.status === "ready" && Boolean(variant.imageUrl)
}

/** A burst clip that finished and has a video to play. */
export function isBurstReady(
  burst: BurstVideoResultItem | null | undefined
): burst is BurstVideoResultItem & { videoUrl: string } {
  return burst?.status === "ready" && Boolean(burst.videoUrl)
}

/** A director draft that finished and has a video to play. */
export function isDraftReady(
  draft: DirectorVideoResultItem | null | undefined
): draft is DirectorVideoResultItem & { videoUrl: string } {
  return draft?.status === "ready" && Boolean(draft.videoUrl)
}

/**
 * Applies `next` only if `item` is still the attempt stamped `startedAt`.
 * A retry result that arrives after a newer run replaced the tile leaves the
 * newer tile alone.
 */
export function resolveAttempt<
  TItem extends AssetLike & { startedAt?: number },
>(item: TItem, startedAt: number, next: (item: TItem) => TItem): TItem {
  return item.status === "generating" && item.startedAt === startedAt
    ? next(item)
    : item
}
