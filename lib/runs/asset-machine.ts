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

/** Minimal shape shared by generated video drafts that support 1080p completion. */
export interface UpscalableDraftAsset extends AssetLike {
  draftId?: string
  draftModelId?: string
  upscaledVideoUrl?: string
  upscaleError?: string
  upscaleStartedAt?: number
  upscaleStatus?: AssetStatus
  videoUrl?: string
}

/** True while a 480p draft is actively being completed at 1080p. */
export function isAssetUpscaling(
  asset: UpscalableDraftAsset | null | undefined
): boolean {
  return asset?.upscaleStatus === "generating"
}

/** True once a 480p draft has finished completing at 1080p and holds a playable URL. */
export function isAssetUpscaleReady(
  asset: UpscalableDraftAsset | null | undefined
): asset is UpscalableDraftAsset & { upscaledVideoUrl: string } {
  return asset?.upscaleStatus === "ready" && Boolean(asset.upscaledVideoUrl)
}

/** True when the last 1080p completion attempt for this draft failed. */
export function hasAssetUpscaleError(
  asset: UpscalableDraftAsset | null | undefined
): boolean {
  return asset?.upscaleStatus === "error"
}

/**
 * True when a finished 480p draft carries its fal `draftId`/`draftModelId`
 * and can be completed at 1080p (first attempt or retry after error).
 */
export function canUpscaleDraftAsset(
  asset: UpscalableDraftAsset | null | undefined
): asset is UpscalableDraftAsset & {
  draftId: string
  draftModelId: string
} {
  return (
    asset?.status === "ready" &&
    Boolean(asset.draftId && asset.draftModelId) &&
    !isAssetUpscaling(asset) &&
    !isAssetUpscaleReady(asset)
  )
}

/** Returns the best playable URL for a burst clip (completed 1080p when ready, otherwise the original clip). */
export function getBurstPlaybackUrl(
  burst: BurstVideoResultItem | null | undefined
): string | undefined {
  if (!burst) return undefined
  return isAssetUpscaleReady(burst) ? burst.upscaledVideoUrl : burst.videoUrl
}

/** Marks a draft asset's 1080p completion as in-flight, clearing any previous upscale error. */
export function markUpscaleGenerating<TItem extends UpscalableDraftAsset>(
  item: TItem,
  startedAt: number
): TItem {
  return {
    ...item,
    upscaleError: undefined,
    upscaleStartedAt: startedAt,
    upscaleStatus: "generating",
  }
}

/** Marks a draft asset's 1080p completion as ready with its persisted video URL. */
export function markUpscaleReady<TItem extends UpscalableDraftAsset>(
  item: TItem,
  videoUrl: string
): TItem {
  return {
    ...item,
    upscaledVideoUrl: videoUrl,
    upscaleError: undefined,
    upscaleStatus: "ready",
  }
}

/** Marks a draft asset's 1080p completion as failed with an error message. */
export function markUpscaleError<TItem extends UpscalableDraftAsset>(
  item: TItem,
  message: string
): TItem {
  return {
    ...item,
    upscaleError: message,
    upscaleStatus: "error",
  }
}

/** Clears draft completion metadata when regenerating a clip from scratch. */
export function clearDraftUpscale<TItem extends UpscalableDraftAsset>(
  item: TItem
): TItem {
  return {
    ...item,
    draftId: undefined,
    draftModelId: undefined,
    upscaledVideoUrl: undefined,
    upscaleError: undefined,
    upscaleStartedAt: undefined,
    upscaleStatus: undefined,
  }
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
