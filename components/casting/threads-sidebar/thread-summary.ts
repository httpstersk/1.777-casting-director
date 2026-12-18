import { isPrevizBuilding } from "@/lib/previz/machine"
import { isRunInFlight } from "@/lib/runs/run-machine"
import type { CastingThread } from "@/lib/storage"
import {
  isVideoSheetBusy,
  isVideoSheetReady,
  isVoiceAuditionBusy,
} from "@/lib/video-sheets/machine"

/** Formats a millisecond timestamp as a compact relative age (e.g. `"5m"`, `"3d"`). */
export function formatRelativeTime(
  timestamp: number,
  now = Date.now()
): string {
  const diffSeconds = Math.max(0, Math.floor((now - timestamp) / 1000))
  if (diffSeconds < 45) return "Now"
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes}m`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}d`
  return `${Math.floor(diffDays / 30)}mo`
}

/** Picks the best available preview image for a thread's sidebar thumbnail. */
export function getThreadPreviewThumbnail(
  thread: CastingThread
): string | null {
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

  return (
    thread.selfieImage ??
    thread.uploadedCharacterSheets[0]?.sheetImageUrl ??
    thread.sceneStillImage ??
    null
  )
}

/** True while any media generation for this thread is still in flight, including in the background. */
export function threadHasActiveWork(thread: CastingThread): boolean {
  return (
    isRunInFlight(thread.castingRun) ||
    isRunInFlight(thread.burstRun) ||
    isRunInFlight(thread.directorRun) ||
    isPrevizBuilding(thread.previz) ||
    thread.directorTakes.some((take) =>
      take.videos.some((video) => video.status === "generating")
    ) ||
    Object.values(thread.characterVideoSheets).some((sheet) =>
      isVideoSheetBusy(sheet)
    ) ||
    Object.values(thread.voiceAuditions).some((audition) =>
      isVoiceAuditionBusy(audition)
    )
  )
}

/** One-line description of how far a thread has progressed through the pipeline. */
export function getThreadStageLabel(thread: CastingThread): string {
  const completedBursts =
    thread.burstRun?.bursts.filter(
      (b) => b.status === "ready" && Boolean(b.videoUrl)
    ).length ?? 0
  if (completedBursts > 0) {
    return `${completedBursts} burst${completedBursts === 1 ? "" : "s"}`
  }

  if (thread.sceneStillImage || thread.sceneBrief.trim()) return "Scene"

  const readyVideoSheets = Object.values(thread.characterVideoSheets).filter(
    (sheet) => isVideoSheetReady(sheet)
  ).length
  if (readyVideoSheets > 0) {
    return `${readyVideoSheets} video sheet${readyVideoSheets === 1 ? "" : "s"}`
  }

  const castCount =
    thread.selectedVariantNumbers.length +
    thread.extraCharacters.length +
    thread.uploadedCharacterSheets.length
  if (Object.keys(thread.characterSheets).length > 0 || castCount > 0) {
    if (
      thread.selectedVariantNumbers.length === 0 &&
      thread.extraCharacters.length === 0 &&
      thread.uploadedCharacterSheets.length > 0
    ) {
      return `${thread.uploadedCharacterSheets.length} sheet${thread.uploadedCharacterSheets.length === 1 ? "" : "s"}`
    }
    return `${castCount} selected`
  }

  const hasPortraits = thread.castingRun?.variants.some(
    (v) => v.status === "ready" && Boolean(v.imageUrl)
  )
  if (hasPortraits) return "Casting"
  if (thread.selfieImage) return "Reference"
  return "Draft"
}

/** Whether a thread matches an already-trimmed sidebar search query (case-insensitive). */
export function matchesSearchQuery(
  thread: CastingThread,
  query: string
): boolean {
  if (!query) return true
  const normalized = query.toLowerCase()
  if (thread.title.toLowerCase().includes(normalized)) return true
  if (thread.steeringNotes.toLowerCase().includes(normalized)) return true
  if (thread.sceneBrief.toLowerCase().includes(normalized)) return true
  if (thread.castingRun?.coherenceNote?.toLowerCase().includes(normalized)) {
    return true
  }
  if (
    thread.uploadedCharacterSheets.some((sheet) =>
      sheet.label.toLowerCase().includes(normalized)
    )
  ) {
    return true
  }
  return Boolean(
    thread.castingRun?.variants.some((v) =>
      v.label.toLowerCase().includes(normalized)
    )
  )
}

/** A labelled run of threads that were last touched in the same period. */
export interface ThreadGroup {
  label: string
  threads: CastingThread[]
}

/**
 * Buckets threads by local calendar day of their last update, newest bucket
 * first. Input order is preserved inside each bucket, and empty buckets are
 * dropped.
 */
export function groupThreadsByRecency(
  threads: readonly CastingThread[],
  now = Date.now()
): ThreadGroup[] {
  function startOfDay(daysAgo: number): number {
    const date = new Date(now)
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - daysAgo)
    return date.getTime()
  }

  const buckets = [
    { label: "Today", since: startOfDay(0) },
    { label: "Yesterday", since: startOfDay(1) },
    { label: "Previous 7 days", since: startOfDay(7) },
    { label: "Earlier", since: Number.NEGATIVE_INFINITY },
  ]
  const grouped = Map.groupBy(threads, (thread) =>
    buckets.find(({ since }) => thread.updatedAt >= since)
  )

  return buckets.flatMap((bucket) => {
    const threads = grouped.get(bucket)
    return threads ? [{ label: bucket.label, threads }] : []
  })
}
