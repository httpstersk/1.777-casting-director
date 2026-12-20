import {
  BURST_UPSCALE_RESOLUTION,
  BURST_VIDEO_POLL_INTERVAL_MS,
  DIRECTOR_DRAFT_COMPLETE_MODEL_IDS,
  DIRECTOR_UPSCALE_POLL_TIMEOUT_MS,
  DIRECTOR_UPSCALE_RESOLUTION,
  type DirectorDraftModelId,
  DRAFT_COMPLETE_ACCEPTS_RESOLUTION,
  type GeneratedMediaCategory,
  MediaCategory,
  VIDEO_SHEET_UPSCALE_RESOLUTION,
} from "./constants"
import { downloadFalVideo, runFalQueueJob } from "./fal-client"
import { assertAllowedRemoteMediaUrl } from "./media-security"
import { persistGeneratedMedia } from "./media-storage"
import { parseDraftId } from "./providers/draft-id"
import { completeProviderDraft } from "./providers/media"
import type { BurstId, DirectorVariationNumber } from "./types"

/** Options for {@link completeBurstDraft}. */
export interface CompleteBurstDraftOptions {
  /** Optional abort signal to cancel the completion request. */
  abortSignal?: AbortSignal
  /** Burst letter (`A`–`F`), used to name the persisted file. */
  burstId: BurstId
  /** fal.ai `draft_id` returned when the 480p burst draft was rendered. */
  draftId: string
  /** fal.ai endpoint that rendered the burst draft; selects the matching completion endpoint. */
  draftModelId: DirectorDraftModelId
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/** Options for {@link completeDirectorDraft}. */
export interface CompleteDirectorDraftOptions {
  /** Optional abort signal to cancel the completion request. */
  abortSignal?: AbortSignal
  /** fal.ai `draft_id` returned when the draft was rendered. */
  draftId: string
  /** fal.ai endpoint that rendered the draft; selects the matching completion endpoint. */
  draftModelId: DirectorDraftModelId
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video slot (`1`–`2`), used to name the persisted file. */
  variationNumber: DirectorVariationNumber
}

/** Result of completing a 480p video draft at 1080p. */
export interface CompleteDirectorDraftResult {
  /** Public `/generated/...` URL of the persisted 1080p MP4. */
  videoUrl: string
}

interface CompleteVideoDraftOptions {
  abortSignal?: AbortSignal
  category: GeneratedMediaCategory
  draftId: string
  draftModelId: DirectorDraftModelId
  prefix: string
  resolution: typeof BURST_UPSCALE_RESOLUTION | typeof DIRECTOR_UPSCALE_RESOLUTION
  threadId?: string
}

/** Builds the fal.ai draft-completion request payload for `draftModelId`. */
export function buildDraftCompletionPayload(options: {
  draftId: string
  draftModelId: DirectorDraftModelId
  resolution: typeof BURST_UPSCALE_RESOLUTION | typeof DIRECTOR_UPSCALE_RESOLUTION
}): Record<string, string> {
  const { draftId, draftModelId, resolution } = options
  return DRAFT_COMPLETE_ACCEPTS_RESOLUTION[draftModelId]
    ? { draft_id: draftId, resolution }
    : { draft_id: draftId }
}

interface FalDraftCompleteResultPayload {
  video?: { url?: string }
}

/**
 * Completes a 480p video draft at 1080p through fal's draft completion
 * endpoint (`draft-to-video` for Kling 4.5, or `draft/complete` for legacy
 * Seedance 2.5 drafts) and persists the finished clip under the requested
 * media category.
 *
 * Calls the queue directly rather than through `@ai-sdk/fal`: draft completion
 * endpoints accept only `draft_id` (and `resolution` for Seedance), while the
 * SDK always adds prompt and aspect-ratio fields. Throws on any failure
 * (expired draft, wrong account, timeout), including when `abortSignal` aborts.
 */
async function completeVideoDraft(
  options: CompleteVideoDraftOptions
): Promise<CompleteDirectorDraftResult> {
  const {
    abortSignal,
    category,
    draftId,
    draftModelId,
    prefix,
    resolution,
    threadId,
  } = options

  const parsedDraft = parseDraftId(draftId)
  if (parsedDraft.provider !== "fal") {
    const completed = await completeProviderDraft({
      abortSignal,
      draftId: parsedDraft.id,
      provider: parsedDraft.provider,
      timeoutMs: DIRECTOR_UPSCALE_POLL_TIMEOUT_MS,
    })
    const videoUrl = await persistGeneratedMedia({
      bytes: completed.bytes,
      category,
      extension: "mp4",
      mediaType: completed.mediaType || "video/mp4",
      prefix,
      requestPayload: completed.requestPayload,
      threadId,
    })
    return { videoUrl }
  }

  const completeModelId = DIRECTOR_DRAFT_COMPLETE_MODEL_IDS[draftModelId]
  const payload = buildDraftCompletionPayload({
    draftId,
    draftModelId,
    resolution,
  })
  const result = await runFalQueueJob<FalDraftCompleteResultPayload>({
    abortSignal,
    endpoint: completeModelId,
    failureMessage: "The 1080p render failed.",
    label: "the 1080p render",
    payload,
    pollIntervalMs: BURST_VIDEO_POLL_INTERVAL_MS,
    timeoutMs: DIRECTOR_UPSCALE_POLL_TIMEOUT_MS,
  })
  const remoteVideoUrl = result.video?.url
  if (!remoteVideoUrl) {
    throw new Error("fal.ai returned no video for the completed draft.")
  }
  assertAllowedRemoteMediaUrl(remoteVideoUrl)

  const { data, mediaType } = await downloadFalVideo({
    abortSignal,
    url: new URL(remoteVideoUrl),
  })

  const videoUrl = await persistGeneratedMedia({
    bytes: data,
    category,
    extension: "mp4",
    requestPayload: payload,
    mediaType: mediaType || "video/mp4",
    prefix,
    threadId,
  })

  return { videoUrl }
}

/**
 * Completes a 480p burst draft at 1080p through the matching fal draft
 * completion endpoint and persists the finished clip under the thread's
 * Bursts folder.
 *
 * @param options - Draft id, the endpoint that issued it, and burst file naming context.
 * @returns The local URL of the 1080p video.
 */
export function completeBurstDraft(
  options: CompleteBurstDraftOptions
): Promise<CompleteDirectorDraftResult> {
  const { abortSignal, burstId, draftId, draftModelId, threadId } = options
  return completeVideoDraft({
    abortSignal,
    category: MediaCategory.Bursts,
    draftId,
    draftModelId,
    prefix: `burst-${burstId.toLowerCase()}-${BURST_UPSCALE_RESOLUTION}`,
    resolution: BURST_UPSCALE_RESOLUTION,
    threadId,
  })
}

/** Options for {@link completeVideoSheetDraft}. */
export interface CompleteVideoSheetDraftOptions {
  /** Optional abort signal to cancel the completion request. */
  abortSignal?: AbortSignal
  /** fal.ai `draft_id` returned when the 480p video sheet draft was rendered. */
  draftId: string
  /** fal.ai endpoint that rendered the video sheet draft. */
  draftModelId: DirectorDraftModelId
  /** Cast slot (`1`–`21`), used to name the persisted file. */
  slot: number
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/**
 * Completes a 480p Character Video Sheet draft at 1080p through the matching
 * fal draft completion endpoint and persists the finished clip under `08-video-sheets`.
 */
export function completeVideoSheetDraft(
  options: CompleteVideoSheetDraftOptions
): Promise<CompleteDirectorDraftResult> {
  const { abortSignal, draftId, draftModelId, slot, threadId } = options
  return completeVideoDraft({
    abortSignal,
    category: MediaCategory.VideoSheets,
    draftId,
    draftModelId,
    prefix: `video-sheet-${String(slot).padStart(2, "0")}-${VIDEO_SHEET_UPSCALE_RESOLUTION}`,
    resolution: VIDEO_SHEET_UPSCALE_RESOLUTION,
    threadId,
  })
}

/**
 * Completes a 480p Director draft at 1080p through the matching fal draft
 * completion endpoint and persists the finished clip under the thread's
 * Director folder.
 *
 * @param options - Draft id, the endpoint that issued it, and file naming context.
 * @returns The local URL of the 1080p video.
 */
export function completeDirectorDraft(
  options: CompleteDirectorDraftOptions
): Promise<CompleteDirectorDraftResult> {
  const { abortSignal, draftId, draftModelId, threadId, variationNumber } =
    options
  return completeVideoDraft({
    abortSignal,
    category: MediaCategory.Director,
    draftId,
    draftModelId,
    prefix: `director-v${variationNumber}-${DIRECTOR_UPSCALE_RESOLUTION}`,
    resolution: DIRECTOR_UPSCALE_RESOLUTION,
    threadId,
  })
}
