import {
  generateImage,
  experimental_generateVideo as generateVideo,
  tool,
} from "ai"

import {
  formatPromptForVideoModel,
  getErrorMessage,
  isNotFoundEndpointError,
  normalizeSeedanceReferences,
  padTwoDigits,
  runWithConcurrency,
} from "@/lib/utils"

import {
  buildFalVideoProviderOptions,
  BURST_IDS,
  BURST_VIDEO_ASPECT_RATIO,
  BURST_VIDEO_CONCURRENCY,
  BURST_VIDEO_DURATION_SECONDS,
  BURST_VIDEO_FALLBACK_MODEL_IDS,
  BURST_VIDEO_POLL_INTERVAL_MS,
  BURST_VIDEO_POLL_TIMEOUT_MS,
  type BurstVideoResolution,
  capReferenceImagesForVideoModel,
  CHARACTER_SHEET_ASPECT_RATIO,
  CHARACTER_SHEET_HEIGHT,
  CHARACTER_SHEET_RESOLUTION,
  CHARACTER_SHEET_WIDTH,
  DEFAULT_VIDEO_SHEET_RESOLUTION,
  DIRECTOR_VIDEO_ASPECT_RATIO,
  DIRECTOR_VIDEO_CONCURRENCY,
  DIRECTOR_VIDEO_MODEL_IDS,
  DIRECTOR_VIDEO_POLL_TIMEOUT_MS,
  FACE_VARIANT_ASPECT_RATIO,
  FACE_VARIANT_CONCURRENCY,
  FACE_VARIANT_IMAGE_HEIGHT,
  FACE_VARIANT_IMAGE_WIDTH,
  FACE_VARIANT_RESOLUTION,
  type FalVideoProviderOptions,
  formatCharacterLabel,
  type GeneratedMediaCategory,
  getBurstDurationSeconds,
  type ImageAspectRatio,
  type ImageModelId,
  type ImageOutputFormat,
  type ImageResolutionTier,
  isBurstVideoDraftResolutionForModel,
  isSceneDigestBurst,
  MAX_REFERENCE_IMAGES,
  MediaCategory,
  normalizeBurstIds,
  resolveBurstVideoResolutionForModel,
  resolveCharacterLabel,
  resolveImageModelOption,
  resolveVideoModelId,
  resolveVideoModelOption,
  SCENE_DIGEST_BURST_POLL_TIMEOUT_MS,
  SCENE_DIGEST_SHOT_COUNT,
  SEEDANCE_2_0_MAX_REFERENCE_IMAGES,
  SEEDANCE_2_0_MODEL_ID_PREFIX,
  SHOT_MIN_DURATION_SECONDS,
  VIDEO_SHEET_ASPECT_RATIO,
  VIDEO_SHEET_DURATION_SECONDS,
  VIDEO_SHEET_POLL_TIMEOUT_MS,
  type VideoModelId,
  VOICE_OPTION_IDS,
  VOICE_OPTIONS_CONCURRENCY,
} from "./constants"
import type { DirectorReferenceSet } from "./director-references"
import { createRecordingFalClient, downloadFalVideo } from "./fal-client"
import { getActiveMediaProvider } from "./providers/context"
import { encodeDraftId } from "./providers/draft-id"
import { isCapabilityAvailable } from "./providers/availability"
import {
  generateProviderImage,
  generateProviderVideo,
} from "./providers/media"
import type { ExtractedFrame } from "./frame-extraction"
import {
  persistRequestRecord,
  persistGeneratedMedia,
  resolveMediaToDataUri,
} from "./media-storage"
import type {
  BurstStreamEvent,
  CastingStreamEvent,
  DirectorChatStreamEvent,
  DirectorStreamEvent,
  EmitEvent,
  VideoSheetStreamEvent,
  VoiceDesignStreamEvent,
} from "./events"
import {
  applyFaceVariantLightingGuardrail,
  applyBurstLookFirstGuardrail,
  applyFaceVariantReferenceBindings,
  applySceneDigestEditingRuleGuardrail,
  buildThreePanelCharacterSheetPrompt,
} from "./prompts"
import {
  createGenerateBurstVideosInputSchema,
  createSelectBurstFramesInputSchema,
  generateDirectorVideosInputSchema,
  generateFaceVariantsInputSchema,
  generateVideoSheetInputSchema,
  generateVoiceOptionsInputSchema,
  proposeRevisionInputSchema,
  submitCameraReportInputSchema,
  submitMoodBoardReportInputSchema,
  submitPrevizLayoutInputSchema,
  submitSceneDigestShotsInputSchema,
  submitShotListInputSchema,
  submitSlotShotListInputSchema,
} from "./schemas"
import type {
  BurstFrameSelect,
  BurstId,
  BurstVideoInputItem,
  BurstVideoResultItem,
  BurstVideosBatchOutput,
  CharacterSheetInput,
  CharacterSheetResult,
  DirectorVariationNumber,
  DirectorVideoInputItem,
  DirectorVideoResultItem,
  DirectorVideosBatchOutput,
  FaceVariantInputItem,
  FaceVariantResultItem,
  FaceVariantsBatchOutput,
  SceneCameraReport,
  SceneMoodBoardReport,
  ShotListDraft,
  VideoSheetInputItem,
  VideoSheetResultItem,
  VoiceDesignBatchOutput,
  VoiceDesignOption,
  VoiceDesignOptionInput,
} from "./types"
import type { SubmitPrevizLayoutInput } from "./schemas"
import { synthesizeSeedAudioVoice } from "./seed-audio"
import { applyVideoSheetBindings, applyVoiceBindings } from "./voice-binding"

/** Pre-built deterministic Scene Digest (`Burst G`) payload merged into `generateBurstVideos`. */
export interface PreparedSceneDigestBurst {
  /** Deterministic Burst G specification. */
  burst: BurstVideoInputItem
  /** 1-based `@Image` indices corresponding to character sheets. */
  characterImageIndices: readonly number[]
  /** Role-ordered reference image data URIs (`@Image1..@Image8`). */
  orderedReferenceImages: readonly string[]
  /** 1-based `@Image` index of the primary scene still when present, otherwise `1`. */
  startImageIndex: number
}

/** Options for creating the `generateBurstVideos` agent tool. */
export interface CreateGenerateBurstVideosToolOptions {
  /** Ordered burst method IDs requested for this run (`A`–`F`). Defaults to Framing (`E`). */
  burstIds?: readonly BurstId[]
  /** Ordered data URIs for `@Image 2..N` (the generated Three-Panel Body Composite character sheets). */
  characterSheetDataUris: readonly string[]
  /** Optional callback invoked with the plan and with each clip as it settles. */
  emit?: EmitEvent<BurstStreamEvent>
  /** Ordered data URIs for the included prop sheets, appended after the character sheets. */
  propSheetDataUris?: readonly string[]
  /** Previz blocking frame data URI, appended last, after the prop sheets. */
  previzImageDataUri?: string
  /** Output resolution for generated burst clips (`480p`, `720p`, `1080p`, or `4k`). Defaults to `1080p`. */
  resolution?: BurstVideoResolution
  /** Optional Burst G (Scene Digest) payload (or in-flight promise) merged into the run's plan and execution. */
  sceneDigestBurst?:
    | PreparedSceneDigestBurst
    | Promise<PreparedSceneDigestBurst>
  /** Data URI for `@Image 1` (the primary uploaded 16:9 Scene Visual Still), when present. */
  sceneStillDataUri?: string
  /** Optional ordered data URIs for all scene references (`@Image 1..M`). */
  sceneStillDataUris?: readonly string[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video model for rendering burst clips. Defaults to Seedance 2.6. */
  videoModel?: VideoModelId
}

/** Options for creating the `generateDirectorVideos` agent tool. */
export interface CreateGenerateDirectorVideosToolOptions {
  /** Setpiece duration in seconds applied to every variation. */
  durationSeconds: number
  /** Optional callback invoked with the plan and with each draft as it settles. */
  emit?: EmitEvent<DirectorStreamEvent>
  /** Sheets, stills, and voices every draft is anchored to. */
  references: DirectorReferenceSet
  /** Save the JSON + TXT prompts for each variation instead of rendering videos. */
  promptsOnly?: boolean
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video model for rendering Director clips. Defaults to Seedance 2.6. */
  videoModel?: VideoModelId
}

/** Resolved character prop reference ready to send to an image-edit model. */
export interface ResolvedPropReference {
  /** Resolved data URI (or allowlisted remote URL) of the prop image. */
  dataUri: string
  /** Short human-readable label describing the prop. */
  label: string
}

/** Options for creating the `generateFaceVariants` agent tool. */
export interface CreateGenerateFaceVariantsToolOptions {
  /** Optional callback invoked with the plan and with each portrait as it settles. */
  emit?: EmitEvent<CastingStreamEvent>
  /** Image model for the 10 portraits. Defaults to Nano Banana 3. */
  imageModel?: ImageModelId
  /** Optional resolved character prop reference images placed after any wardrobe references. */
  propSheets?: readonly ResolvedPropReference[]
  /** Data URI of the primary uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional ordered data URIs of all uploaded reference photos of the same person (`Image 1..R`). */
  selfieDataUris?: readonly string[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Optional resolved wardrobe reference image data URIs (`Image R+1..`). */
  wardrobeDataUris?: readonly string[]
}

/** Options for generating a single burst clip on the selected video model. */
export interface GenerateBurstClipOptions {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
  /** Burst specification (id, grammar, title, prompt). */
  burst: BurstVideoInputItem
  /** Optional explicit 1-based `@Image` indices for character sheets (e.g. character-first order in Burst G). */
  characterImageIndices?: readonly number[]
  /** Number of character sheets following the scene image(s) (used when `characterImageIndices` is omitted). */
  characterSheetCount?: number
  /** Ordered reference images in exact `@Image1..@ImageN` order for this burst. */
  orderedReferenceImages: readonly string[]
  /** Output resolution for this burst clip (`480p`, `720p`, `1080p`, or `4k`). Defaults to `1080p`. */
  resolution?: BurstVideoResolution
  /** Number of leading scene reference images (`0` when Burst G runs without a still, `1` for a still, `2`–`6` for a mood board). Defaults to `1`. */
  sceneImageCount?: number
  /** 1-based `@Image` index mapped to `start_image_url` on single-frame I2V models (defaults to `1`). */
  startImageIndex?: number
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video model for rendering this clip. Defaults to Seedance 2.6. */
  videoModel?: VideoModelId
}

/** Options for generating a single Director clip on the selected video model. */
export interface GenerateDirectorClipOptions {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
  /** Setpiece duration in seconds. */
  durationSeconds: number
  /** Save prompt files without rendering a video. */
  promptsOnly?: boolean
  /** Sheets, stills, and voices: character sheets first, then the selected stills. */
  references: DirectorReferenceSet
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Variation specification (slot, style label, prompt). */
  video: DirectorVideoInputItem
  /** Video model for rendering this clip. Defaults to Seedance 2.6. */
  videoModel?: VideoModelId
}

/** Options for generating a single face variant portrait. */
export interface GenerateFaceVariantImageOptions {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
  /** Image model for the portrait. Defaults to Nano Banana 3. */
  imageModel?: ImageModelId
  /** Optional resolved character prop reference images placed after any wardrobe references. */
  propSheets?: readonly ResolvedPropReference[]
  /** Data URI of the primary uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional ordered data URIs of all uploaded reference photos of the same person (`Image 1..R`). */
  selfieDataUris?: readonly string[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Variant specification designed by the Casting Director agent. */
  variant: FaceVariantInputItem
  /** Optional resolved wardrobe reference image data URIs (`Image R+1..`). */
  wardrobeDataUris?: readonly string[]
}

/** Options for generating a single Three-Panel Body Composite character sheet. */
export interface GenerateCharacterSheetOptions extends CharacterSheetInput {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
}

/** Inputs for {@link renderFalVideo}. */
interface RenderFalVideoOptions {
  abortSignal?: AbortSignal
  /** Aspect ratio passed to `generateVideo` when the endpoint accepts `aspect_ratio`. Omitted for Kling 4.5. */
  aspectRatio?:
    typeof BURST_VIDEO_ASPECT_RATIO | typeof DIRECTOR_VIDEO_ASPECT_RATIO
  candidateModelIds: readonly string[]
  /** Records the `draft_id` fal returns, for drafts that can be completed at 1080p later. */
  captureDraftId?: boolean
  category: GeneratedMediaCategory
  /** Complete providerOptions.fal payload for the target video endpoint. */
  falOptions: FalVideoProviderOptions
  pollTimeoutMs: number
  prefix: string
  prompt: string
  threadId?: string
  /** Selected video model, used to pick the endpoint on Replicate and Pika API. */
  videoModel: VideoModelId
}

/**
 * Result of {@link renderFalVideo}: the persisted URL (plus the endpoint that
 * rendered it and any captured `draft_id`) or the last error.
 */
type RenderFalVideoResult =
  | { draftId?: string; error?: undefined; modelId: string; videoUrl: string }
  | { error: unknown; videoUrl?: undefined }

/**
 * Renders a video clip on fal.ai with `experimental_generateVideo`
 * (`@ai-sdk/fal`), trying each candidate endpoint in order and moving on only
 * when the endpoint is not found. The finished clip is persisted locally.
 *
 * Re-throws when `abortSignal` is aborted; any other failure is returned.
 */
async function renderFalVideo(
  options: RenderFalVideoOptions
): Promise<RenderFalVideoResult> {
  const {
    abortSignal,
    aspectRatio,
    candidateModelIds,
    captureDraftId = false,
    category,
    falOptions,
    pollTimeoutMs,
    prefix,
    prompt,
    threadId,
    videoModel,
  } = options

  const provider = getActiveMediaProvider()
  if (provider !== "fal") {
    try {
      const canDraft =
        captureDraftId && isCapabilityAvailable(provider, "draftUpscale")
      const video = await generateProviderVideo({
        abortSignal,
        captureDraftId: canDraft,
        model: videoModel,
        pollIntervalMs: BURST_VIDEO_POLL_INTERVAL_MS,
        provider,
        request: { options: falOptions, prompt },
        timeoutMs: pollTimeoutMs,
      })
      const videoUrl = await persistGeneratedMedia({
        bytes: video.bytes,
        category,
        extension: "mp4",
        mediaType: video.mediaType || "video/mp4",
        prefix,
        requestPayload: video.requestPayload,
        threadId,
      })
      return {
        draftId: video.draftId ? encodeDraftId(provider, video.draftId) : undefined,
        // Draft completion keys off the fal endpoint, so keep that as the model id.
        modelId: candidateModelIds[0] ?? video.endpointId,
        videoUrl,
      }
    } catch (error) {
      if (abortSignal?.aborted) throw abortSignal.reason
      return { error }
    }
  }

  async function tryModel(index: number): Promise<RenderFalVideoResult> {
    const modelId = candidateModelIds[index]
    const fal = createRecordingFalClient()
    try {
      const { video } = await generateVideo({
        abortSignal,
        ...(aspectRatio ? { aspectRatio } : {}),
        download: downloadFalVideo,
        maxRetries: 0,
        model: fal.client.video(modelId),
        poll: {
          intervalMs: BURST_VIDEO_POLL_INTERVAL_MS,
          timeoutMs: pollTimeoutMs,
        },
        prompt,
        providerOptions: {
          fal: {
            ...falOptions,
          },
        },
      })

      const videoUrl = await persistGeneratedMedia({
        bytes: video.uint8Array,
        category,
        extension: "mp4",
        requestPayload: fal.getRequestPayload(),
        mediaType: video.mediaType || "video/mp4",
        prefix,
        threadId,
      })

      return {
        draftId: captureDraftId ? fal.getDraftId() : undefined,
        modelId,
        videoUrl,
      }
    } catch (error) {
      if (abortSignal?.aborted) {
        throw abortSignal.reason
      }
      const hasFallback = index + 1 < candidateModelIds.length
      return hasFallback && isNotFoundEndpointError(error)
        ? tryModel(index + 1)
        : { error }
    }
  }

  return candidateModelIds.length > 0 ? tryModel(0) : { error: undefined }
}

/**
 * Resolves the fal candidate endpoints and options for a 5-second burst clip
 * on the requested `videoModel` (Seedance 2.6 by default).
 *
 * - Seedance 2.6: supports `"720p"`, `"1080p"`, and `"4k"` (`"480p"` coerces to
 *   `"1080p"`), with no draft flag. Seedance 2.0 fallback is only eligible at
 *   `"720p"` within its 9-image reference ceiling.
 * - HappyWan: supports `"480p"`, `"720p"`, and `"1080p"` (`"4k"` coerces to
 *   `"1080p"`), using `reference_image_urls`, integer `duration`, and `audio`.
 * - Muse Video 2: fixed `"720p"` using `reference_image_urls` (up to 20) and
 *   integer `duration` with native audio.
 * - Kling 4.5: supports `"480p"` (Draft Mode with `draft_id`) and `"1080p"`
 *   (`"720p"`/`"4k"` coerce to `"1080p"`), using `start_image_url` and
 *   integer `duration`.
 */
export function buildBurstVideoRequest(options: {
  durationSeconds?: number
  orderedReferenceImageCount: number
  orderedReferenceImages?: readonly string[]
  resolution?: BurstVideoResolution
  startImageUrl?: string
  videoModel?: VideoModelId
}) {
  const durationSeconds =
    options.durationSeconds ?? BURST_VIDEO_DURATION_SECONDS
  const videoModel = resolveVideoModelId(options.videoModel)
  const modelOption = resolveVideoModelOption(videoModel)
  const resolution = resolveBurstVideoResolutionForModel(
    options.resolution,
    videoModel
  )
  const draft = isBurstVideoDraftResolutionForModel(resolution, videoModel)

  if (videoModel === "seedance-2.6") {
    const canFallbackToSeedance20 =
      !draft &&
      durationSeconds <= BURST_VIDEO_DURATION_SECONDS &&
      options.orderedReferenceImageCount <= SEEDANCE_2_0_MAX_REFERENCE_IMAGES &&
      resolution === "720p"

    const baseFalOptions: FalVideoProviderOptions = {
      duration: String(durationSeconds),
      generate_audio: false,
      resolution,
    }

    const providerOptions = options.orderedReferenceImages
      ? buildFalVideoProviderOptions({
          aspectRatio: BURST_VIDEO_ASPECT_RATIO,
          draft,
          durationSeconds,
          generateAudio: false,
          orderedReferenceImages: options.orderedReferenceImages,
          resolution,
          videoModel,
        })
      : { aspectRatio: BURST_VIDEO_ASPECT_RATIO, falOptions: baseFalOptions }

    return {
      aspectRatio: providerOptions.aspectRatio,
      candidateModelIds: BURST_VIDEO_FALLBACK_MODEL_IDS.filter(
        (modelId) =>
          !modelId.startsWith(SEEDANCE_2_0_MODEL_ID_PREFIX) ||
          canFallbackToSeedance20
      ),
      captureDraftId: draft,
      falOptions: providerOptions.falOptions,
      resolution,
      videoModel,
    }
  }

  const providerOptions = buildFalVideoProviderOptions({
    aspectRatio: BURST_VIDEO_ASPECT_RATIO,
    draft,
    durationSeconds,
    generateAudio: false,
    orderedReferenceImages: options.orderedReferenceImages ?? [],
    resolution,
    startImageUrl: options.startImageUrl ?? options.orderedReferenceImages?.[0],
    videoModel,
  })

  return {
    aspectRatio: providerOptions.aspectRatio,
    candidateModelIds: [modelOption.endpointId] as readonly string[],
    captureDraftId: draft,
    falOptions: providerOptions.falOptions,
    resolution,
    videoModel,
  }
}

/**
 * Generates a single burst clip (`5s` for `A`–`F`, `30s` for `G` Scene Digest)
 * on the selected fal.ai video model (`experimental_generateVideo`).
 *
 * Never throws for generation failures (returns `status: "error"`), but
 * re-throws when `abortSignal` is aborted.
 *
 * @param options - Burst spec, ordered reference images, resolution, video model, and optional abort signal.
 * @returns The settled burst clip result.
 */
export async function generateBurstClip(
  options: GenerateBurstClipOptions
): Promise<BurstVideoResultItem> {
  const {
    abortSignal,
    burst,
    characterSheetCount = 0,
    orderedReferenceImages,
    sceneImageCount = 1,
  } = options
  const effectiveSceneImageCount = Math.max(0, sceneImageCount)
  const durationSeconds = getBurstDurationSeconds(burst.burstId)
  const videoModel = resolveVideoModelId(options.videoModel)
  const effectiveReferenceImages = capReferenceImagesForVideoModel(
    orderedReferenceImages,
    videoModel
  )
  const normalizedBasePrompt = normalizeSeedanceReferences(
    burst.prompt,
    effectiveReferenceImages.length
  )
  const normalizedPrompt = isSceneDigestBurst(burst.burstId)
    ? applySceneDigestEditingRuleGuardrail(
        normalizedBasePrompt,
        durationSeconds
      )
    : applyBurstLookFirstGuardrail(normalizedBasePrompt)
  const characterImageIndices =
    options.characterImageIndices ??
    Array.from(
      { length: characterSheetCount },
      (_, idx) => idx + Math.max(1, effectiveSceneImageCount) + 1
    )
  const startImageIndex = options.startImageIndex ?? 1
  const startImageUrl =
    effectiveReferenceImages[startImageIndex - 1] ?? effectiveReferenceImages[0]
  const dispatchedPrompt = formatPromptForVideoModel(normalizedPrompt, {
    characterImageIndices,
    startImageIndex,
    videoModel,
  })
  const { aspectRatio, candidateModelIds, captureDraftId, falOptions, resolution } =
    buildBurstVideoRequest({
      durationSeconds,
      orderedReferenceImageCount: effectiveReferenceImages.length,
      orderedReferenceImages: effectiveReferenceImages,
      resolution: options.resolution,
      startImageUrl,
      videoModel,
    })

  const result = await renderFalVideo({
    abortSignal,
    aspectRatio,
    candidateModelIds,
    captureDraftId,
    category: MediaCategory.Bursts,
    falOptions,
    pollTimeoutMs:
      durationSeconds > BURST_VIDEO_DURATION_SECONDS
        ? SCENE_DIGEST_BURST_POLL_TIMEOUT_MS
        : BURST_VIDEO_POLL_TIMEOUT_MS,
    prefix: `burst-${burst.burstId.toLowerCase()}`,
    prompt: dispatchedPrompt,
    threadId: options.threadId,
    videoModel,
  })

  if (result.videoUrl) {
    return {
      ...burst,
      ...(captureDraftId
        ? { draftId: result.draftId, draftModelId: result.modelId }
        : {}),
      durationSeconds,
      prompt: normalizedPrompt,
      resolution,
      status: "ready",
      videoModel,
      videoUrl: result.videoUrl,
    }
  }

  return {
    ...burst,
    durationSeconds,
    error: getErrorMessage(result.error, "Burst video generation failed."),
    prompt: normalizedPrompt,
    resolution,
    status: "error",
    videoModel,
  }
}

/**
 * Builds the request every Director clip shares: the canonical stored prompt
 * (references clamped), the model-formatted dispatched prompt (with character
 * voices bound when supported), candidate endpoints, and fal options. Both a
 * real render and the prompts-only export call this, so they cannot drift apart.
 */
export function buildDirectorVideoRequest(options: {
  durationSeconds: number
  references: DirectorReferenceSet
  video: DirectorVideoInputItem
  videoModel?: VideoModelId
}) {
  const { durationSeconds, references, video } = options
  const videoModel = resolveVideoModelId(options.videoModel)
  const modelOption = resolveVideoModelOption(videoModel)
  const {
    frameDataUris,
    orderedReferenceImages,
    sheetDataUris,
    videoSheets = [],
    voices,
  } = references

  const effectiveReferenceImages = capReferenceImagesForVideoModel(
    orderedReferenceImages,
    videoModel
  )
  const storedPrompt = normalizeSeedanceReferences(
    video.prompt,
    effectiveReferenceImages.length
  )
  const activeVoices = modelOption.supportsVoiceReferences
    ? voices.slice(0, modelOption.falSchema.maxVoiceReferences)
    : []
  const activeVideoSheets = modelOption.supportsVideoReferences
    ? videoSheets.slice(0, modelOption.falSchema.maxVideoReferences)
    : []
  const promptWithVoices =
    activeVoices.length > 0
      ? applyVoiceBindings(storedPrompt, activeVoices)
      : storedPrompt
  const promptWithBindings =
    activeVideoSheets.length > 0
      ? applyVideoSheetBindings(promptWithVoices, activeVideoSheets)
      : promptWithVoices
  const characterImageIndices = Array.from(
    { length: sheetDataUris.length },
    (_, idx) => idx + 1
  )
  const startImageIndex =
    frameDataUris.length > 0 ? sheetDataUris.length + 1 : 1
  const prompt = formatPromptForVideoModel(promptWithBindings, {
    characterImageIndices,
    startImageIndex,
    videoModel,
  })

  const resolution = modelOption.directorResolution
  const captureDraftId = modelOption.supportsDraftUpscale
  const audioUrls = activeVoices.map((voice) => voice.audioDataUri)
  const videoUrls = activeVideoSheets.map((sheet) => sheet.videoUrl)

  const { aspectRatio, falOptions } = buildFalVideoProviderOptions({
    aspectRatio: DIRECTOR_VIDEO_ASPECT_RATIO,
    audioUrls,
    draft: captureDraftId,
    durationSeconds,
    generateAudio: true,
    orderedReferenceImages: effectiveReferenceImages,
    resolution,
    startImageUrl: frameDataUris[0] ?? orderedReferenceImages[0],
    videoModel,
    videoUrls,
  })

  const candidateModelIds: readonly string[] =
    videoModel === "seedance-2.6"
      ? DIRECTOR_VIDEO_MODEL_IDS
      : [modelOption.endpointId]

  return {
    aspectRatio,
    audioUrls,
    candidateModelIds,
    captureDraftId,
    falOptions,
    prompt,
    resolution,
    storedPrompt,
    videoModel,
    videoUrls,
  }
}

/**
 * Generates a single Director clip on the selected video model:
 * - Seedance 2.6: direct 1080p render with multi-image, video-sheet, and voice
 *   references (`image_urls`, `video_urls`, `audio_urls`).
 * - HappyWan: direct 1080p render with `reference_image_urls` + `reference_audio_urls`.
 * - Muse Video 2: direct 720p render with `reference_image_urls` (up to 20) +
 *   `reference_audio_urls` (up to 5) and synchronized native audio.
 * - Kling 4.5: 480p draft animating from the first selected Step 08 still
 *   (`start_image_url`), capturing `draftId` for 1080p `draft-to-video` completion.
 *
 * Never throws for generation failures (returns `status: "error"`), but
 * re-throws when `abortSignal` is aborted.
 *
 * @param options - Variation spec, references, duration, video model, and optional abort signal.
 * @returns The settled Director clip result.
 */
export async function generateDirectorClip(
  options: GenerateDirectorClipOptions
): Promise<DirectorVideoResultItem> {
  const { abortSignal, durationSeconds, references, video, videoModel } =
    options
  if (options.promptsOnly) {
    abortSignal?.throwIfAborted()
    return saveDirectorPromptRecord(options)
  }
  const request = buildDirectorVideoRequest({
    durationSeconds,
    references,
    video,
    videoModel,
  })

  const result = await renderFalVideo({
    abortSignal,
    aspectRatio: request.aspectRatio,
    candidateModelIds: request.candidateModelIds,
    captureDraftId: request.captureDraftId,
    category: MediaCategory.Director,
    falOptions: request.falOptions,
    pollTimeoutMs: DIRECTOR_VIDEO_POLL_TIMEOUT_MS,
    prefix: `director-v${video.variationNumber}`,
    prompt: request.prompt,
    threadId: options.threadId,
    videoModel: request.videoModel,
  })

  if (result.videoUrl) {
    return {
      ...video,
      ...(request.captureDraftId
        ? { draftId: result.draftId, draftModelId: result.modelId }
        : {}),
      durationSeconds,
      prompt: request.storedPrompt,
      resolution: request.resolution,
      status: "ready",
      videoModel: request.videoModel,
      videoUrl: result.videoUrl,
    }
  }

  return {
    ...video,
    durationSeconds,
    error: getErrorMessage(result.error, "Director video generation failed."),
    prompt: request.storedPrompt,
    resolution: request.resolution,
    status: "error",
    videoModel: request.videoModel,
  }
}

/**
 * Saves the fal.ai video request for a Director variation as `.json` + `.txt`
 * without rendering it. The JSON mirrors the body a real render sends for the
 * selected video model.
 */
async function saveDirectorPromptRecord(options: {
  durationSeconds: number
  references: DirectorReferenceSet
  threadId?: string
  video: DirectorVideoInputItem
  videoModel?: VideoModelId
}): Promise<DirectorVideoResultItem> {
  const { durationSeconds, references, video, videoModel } = options
  const request = buildDirectorVideoRequest({
    durationSeconds,
    references,
    video,
    videoModel,
  })

  try {
    const { jsonUrl, txtUrl } = await persistRequestRecord({
      category: MediaCategory.Director,
      payload: {
        ...request.falOptions,
        model: request.candidateModelIds[0],
        prompt: request.prompt,
      },
      prefix: `director-v${video.variationNumber}`,
      threadId: options.threadId,
    })
    return {
      ...video,
      durationSeconds,
      prompt: request.storedPrompt,
      promptJsonUrl: jsonUrl,
      promptTxtUrl: txtUrl,
      resolution: request.resolution,
      status: "ready",
      videoModel: request.videoModel,
    }
  } catch (error) {
    return {
      ...video,
      durationSeconds,
      error: getErrorMessage(error, "Saving the prompt files failed."),
      prompt: request.storedPrompt,
      resolution: request.resolution,
      status: "error",
      videoModel: request.videoModel,
    }
  }
}

/** Sizing and model parameters for {@link buildReferenceImageRequest}. */
export interface ReferenceImageRequestOptions {
  /** Target aspect ratio sent to aspect+resolution models (Nano Banana 3). */
  aspectRatio: ImageAspectRatio
  /** Target pixel height sent to pixel-dimension models (Seedream 5.5, GPT Image 2.6 Sunburst). */
  imageHeight: number
  /** Image model override; defaults to {@link DEFAULT_IMAGE_MODEL}. */
  imageModel: ImageModelId | undefined
  /** Target pixel width sent to pixel-dimension models (Seedream 5.5, GPT Image 2.6 Sunburst). */
  imageWidth: number
  /** File format requested from models that honor `output_format`. */
  outputFormat?: ImageOutputFormat
  /** Target resolution tier sent to aspect+resolution models (Nano Banana 3). */
  resolution: ImageResolutionTier
}

/** Inputs for {@link generateReferenceImage}. */
export interface GenerateReferenceImageOptions
  extends ReferenceImageRequestOptions {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
  /** Ordered reference image data URIs forwarded via `image_urls`. */
  images: readonly string[]
  /** Text edit prompt describing the desired image output. */
  prompt: string
}

/**
 * Resolves the fal endpoint and provider options for a reference-guided image
 * generation from the model's declared capabilities in {@link IMAGE_MODEL_OPTIONS}.
 *
 * All selectable models accept `image_urls` (populated by `@ai-sdk/fal` from
 * `prompt.images` when `useMultipleImages` is enabled). Aspect+resolution
 * models (Nano Banana 3) take `aspect_ratio` and `resolution`, while
 * pixel-dimension models (Seedream 5.5, GPT Image 2.6 Sunburst) take
 * `image_size: { width, height }`.
 */
export function buildReferenceImageRequest(
  options: ReferenceImageRequestOptions
) {
  const modelOption = resolveImageModelOption(options.imageModel)
  const sizingOptions =
    modelOption.sizingMode === "aspect-resolution"
      ? {
          aspect_ratio: options.aspectRatio,
          resolution: options.resolution,
        }
      : {
          image_size: {
            height: options.imageHeight,
            width: options.imageWidth,
          },
        }

  return {
    modelId: modelOption.endpointId,
    providerOptions: {
      fal: {
        ...sizingOptions,
        useMultipleImages: true,
        ...(modelOption.quality ? { quality: modelOption.quality } : {}),
        ...(modelOption.supportsOutputFormat &&
        options.outputFormat !== undefined
          ? { outputFormat: options.outputFormat }
          : {}),
      },
    },
  }
}

/**
 * Runs a single reference-guided image generation on the selected fal.ai image
 * model and returns the generated image alongside the recorded outbound payload.
 */
export async function generateReferenceImage(
  options: GenerateReferenceImageOptions
) {
  const provider = getActiveMediaProvider()
  if (provider !== "fal") {
    const modelOption = resolveImageModelOption(options.imageModel)
    const generated = await generateProviderImage({
      abortSignal: options.abortSignal,
      model: modelOption.id,
      provider,
      request: {
        aspectRatio: options.aspectRatio,
        height: options.imageHeight,
        images: options.images,
        outputFormat: modelOption.supportsOutputFormat
          ? options.outputFormat
          : undefined,
        prompt: options.prompt,
        quality: modelOption.quality,
        resolution: options.resolution,
        width: options.imageWidth,
      },
    })
    return {
      image: {
        mediaType: generated.mediaType,
        uint8Array: generated.bytes,
      },
      requestPayload: generated.requestPayload,
    }
  }

  const fal = createRecordingFalClient()
  const request = buildReferenceImageRequest({
    aspectRatio: options.aspectRatio,
    imageHeight: options.imageHeight,
    imageModel: options.imageModel,
    imageWidth: options.imageWidth,
    outputFormat: options.outputFormat,
    resolution: options.resolution,
  })
  const { image } = await generateImage({
    abortSignal: options.abortSignal,
    maxRetries: 0,
    model: fal.client.image(request.modelId),
    prompt: {
      images: [...options.images],
      text: options.prompt,
    },
    providerOptions: request.providerOptions,
  })

  return {
    requestPayload: fal.getRequestPayload(),
    image,
  }
}

/**
 * Normalizes primary + optional multi-reference subject portrait inputs into a
 * deduplicated, ordered list capped at {@link MAX_REFERENCE_IMAGES}, always
 * keeping the primary reference first.
 */
export function normalizeSelfieInputs(
  primary: string,
  all?: readonly string[]
): string[] {
  const candidates =
    all && all.length > 0
      ? all.includes(primary)
        ? all
        : [primary, ...all]
      : [primary]

  const seen = new Set<string>()
  const unique: string[] = []
  for (const item of candidates) {
    if (!item || seen.has(item)) continue
    seen.add(item)
    unique.push(item)
    if (unique.length >= MAX_REFERENCE_IMAGES) break
  }
  return unique
}

/**
 * Caps optional additional person reference images so the total `image_urls`
 * payload never exceeds the target image model's `maxReferenceImages` limit,
 * preserving primary portrait, wardrobe, prop, and lighting images first.
 */
export function budgetAdditionalReferenceImages(options: {
  additionalImages: readonly string[]
  fixedImageCount: number
  imageModel?: ImageModelId
}): string[] {
  const { maxReferenceImages } = resolveImageModelOption(options.imageModel)
  const available = Math.max(0, maxReferenceImages - options.fixedImageCount)
  return options.additionalImages.slice(0, available)
}

/**
 * Generates a single 3:4 portrait variant from one or more reference photos of
 * the same person on the selected image model (Nano Banana 3 by default) and
 * persists it locally.
 *
 * Never throws for generation failures (returns `status: "error"`), but
 * re-throws when `abortSignal` is aborted.
 *
 * @param options - Selfie data URI(s), variant spec, image model, and optional abort signal.
 * @returns The settled face variant result.
 */
export async function generateFaceVariantImage(
  options: GenerateFaceVariantImageOptions
): Promise<FaceVariantResultItem> {
  const {
    abortSignal,
    propSheets = [],
    selfieDataUri,
    selfieDataUris,
    wardrobeDataUris = [],
  } = options
  const variant: FaceVariantInputItem = {
    ...options.variant,
    label: formatCharacterLabel(options.variant.variantNumber),
  }
  try {
    const normalizedSelfies = normalizeSelfieInputs(
      selfieDataUri,
      selfieDataUris
    )
    const budgetedExtraSelfies = budgetAdditionalReferenceImages({
      additionalImages: normalizedSelfies.slice(1),
      fixedImageCount: 1 + wardrobeDataUris.length + propSheets.length,
      imageModel: options.imageModel,
    })
    const effectiveSelfies = [normalizedSelfies[0]!, ...budgetedExtraSelfies]

    const promptText = applyFaceVariantLightingGuardrail(
      applyFaceVariantReferenceBindings(variant.prompt, {
        propLabels: propSheets.map((prop) => prop.label),
        referenceImageCount: effectiveSelfies.length,
        wardrobeImageCount: wardrobeDataUris.length,
      })
    )
    const { requestPayload, image } = await generateReferenceImage({
      abortSignal,
      aspectRatio: FACE_VARIANT_ASPECT_RATIO,
      imageHeight: FACE_VARIANT_IMAGE_HEIGHT,
      imageModel: options.imageModel,
      imageWidth: FACE_VARIANT_IMAGE_WIDTH,
      images: [
        ...effectiveSelfies,
        ...wardrobeDataUris,
        ...propSheets.map((prop) => prop.dataUri),
      ],
      outputFormat: "jpeg",
      prompt: promptText,
      resolution: FACE_VARIANT_RESOLUTION,
    })

    const imageUrl = await persistGeneratedMedia({
      bytes: image.uint8Array,
      category: MediaCategory.Variants,
      extension: "jpg",
      requestPayload,
      mediaType: image.mediaType || "image/jpeg",
      prefix: `variant-${padTwoDigits(variant.variantNumber)}`,
      threadId: options.threadId,
    })

    return {
      ...variant,
      imageUrl,
      status: "ready",
    }
  } catch (error) {
    if (abortSignal?.aborted) {
      throw abortSignal.reason
    }
    return {
      ...variant,
      error: getErrorMessage(error, "Face variant generation failed."),
      status: "error",
    }
  }
}

/**
 * Creates the `generateBurstVideos` AI SDK tool for the Burst Shooting Director agent.
 *
 * Emits a `burst.plan` event as soon as the agent submits its specs, then a
 * `burst.video` event as each requested clip settles.
 *
 * @param options - Scene still data URI (`@Image 1`), character sheet data URIs (`@Image 2..N`), requested burst IDs, optional prop sheet data URIs, and `emit`.
 * @returns An AI SDK `tool` instance.
 */
export function createGenerateBurstVideosTool(
  options: CreateGenerateBurstVideosToolOptions
) {
  const {
    burstIds,
    characterSheetDataUris,
    emit,
    previzImageDataUri,
    propSheetDataUris = [],
    resolution,
    sceneDigestBurst,
    sceneStillDataUri,
    sceneStillDataUris,
    videoModel,
  } = options
  const modelOption = resolveVideoModelOption(videoModel)
  const requestedBurstIds = normalizeBurstIds(burstIds) as [
    BurstId,
    ...BurstId[],
  ]
  const resolvedSceneImages =
    sceneStillDataUris && sceneStillDataUris.length > 0
      ? [...sceneStillDataUris]
      : sceneStillDataUri
        ? [sceneStillDataUri]
        : []
  const orderedReferenceImages = [
    ...resolvedSceneImages,
    ...characterSheetDataUris,
    ...propSheetDataUris,
    ...(previzImageDataUri ? [previzImageDataUri] : []),
  ]
  const idList = requestedBurstIds
    .map((id) => `${id} (${getBurstDurationSeconds(id)}s)`)
    .join(", ")
  const count = requestedBurstIds.length
  const sceneAnchorLabel =
    resolvedSceneImages.length > 1
      ? `@Image 1..@Image ${resolvedSceneImages.length} (Scene Mood Board)`
      : "@Image 1 (Scene Visual Still)"

  return tool({
    description: `Generate ${count} ${modelOption.longLabel} burst ${count === 1 ? "video" : "videos"} (${idList}) anchored to ${sceneAnchorLabel}, the character sheets, and any prop sheets that follow them. Call this tool exactly once.`,
    execute: async (
      { bursts },
      { abortSignal }
    ): Promise<BurstVideosBatchOutput> => {
      const resolvedSceneDigestBurst = sceneDigestBurst
        ? await sceneDigestBurst
        : undefined
      const mergedBursts = resolvedSceneDigestBurst
        ? [
            ...bursts.filter((item) => !isSceneDigestBurst(item.burstId)),
            resolvedSceneDigestBurst.burst,
          ].toSorted(
            (a, b) => BURST_IDS.indexOf(a.burstId) - BURST_IDS.indexOf(b.burstId)
          )
        : bursts

      emit?.({
        bursts: mergedBursts,
        type: "burst.plan",
      })

      const results = await runWithConcurrency(
        mergedBursts,
        BURST_VIDEO_CONCURRENCY,
        async (burst) => {
          const isDigest =
            isSceneDigestBurst(burst.burstId) && resolvedSceneDigestBurst
          const result = await generateBurstClip({
            abortSignal,
            burst,
            ...(isDigest
              ? {
                  characterImageIndices:
                    resolvedSceneDigestBurst.characterImageIndices,
                  orderedReferenceImages:
                    resolvedSceneDigestBurst.orderedReferenceImages,
                  sceneImageCount: resolvedSceneImages.length,
                  startImageIndex: resolvedSceneDigestBurst.startImageIndex,
                }
              : {
                  characterSheetCount: characterSheetDataUris.length,
                  orderedReferenceImages,
                  sceneImageCount: resolvedSceneImages.length,
                }),
            resolution,
            threadId: options.threadId,
            videoModel,
          })
          emit?.({ burst: result, type: "burst.video" })
          return result
        }
      )

      return {
        bursts: results,
      }
    },
    inputSchema: createGenerateBurstVideosInputSchema(requestedBurstIds),
  })
}

/**
 * Creates the `generateDirectorVideos` AI SDK tool for the Epic Director agent.
 *
 * Emits a `director.plan` event as soon as the agent submits its two
 * videos (continuous shot, then multi-shot cut), then a `director.video` event as each clip settles.
 *
 * @param options - Ordered reference images (`@Image 1..N`), duration, video model, and `emit`.
 * @returns An AI SDK `tool` instance.
 */
export function createGenerateDirectorVideosTool(
  options: CreateGenerateDirectorVideosToolOptions
) {
  const { durationSeconds, emit, promptsOnly, references, videoModel } = options
  const modelOption = resolveVideoModelOption(videoModel)

  return tool({
    description: `Render the two ${modelOption.longLabel} Epic Director videos (${modelOption.directorResolution}), anchored to the character sheets and selected stills: videos[0] is the continuous shot and videos[1] is the multi-shot cut. Call this tool exactly once with exactly two videos.`,
    execute: async (
      { videos },
      { abortSignal }
    ): Promise<DirectorVideosBatchOutput> => {
      const plan: DirectorVideoInputItem[] = videos.map((video, index) => ({
        ...video,
        variationNumber: (index + 1) as DirectorVariationNumber,
      }))

      emit?.({ type: "director.plan", videos: plan })

      const results = await runWithConcurrency(
        plan,
        DIRECTOR_VIDEO_CONCURRENCY,
        async (video) => {
          const result = await generateDirectorClip({
            abortSignal,
            durationSeconds,
            promptsOnly,
            references,
            threadId: options.threadId,
            video,
            videoModel,
          })
          emit?.({ type: "director.video", video: result })
          return result
        }
      )

      return { videos: results }
    },
    inputSchema: generateDirectorVideosInputSchema,
  })
}

/** Options for creating the `selectBurstFrames` agent tool. */
export interface CreateSelectBurstFramesToolOptions {
  /** Burst letter used for filename prefixes. */
  burstId: BurstId
  /** Ordered candidate frames extracted from the burst clip. */
  candidates: readonly ExtractedFrame[]
  /** Inclusive 1-based upper bound for frame numbers in this batch. */
  maxFrameNumber?: number
  /** Inclusive 1-based lower bound for frame numbers in this batch. */
  minFrameNumber?: number
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/**
 * Creates the `selectBurstFrames` AI SDK tool for the Frame Selects Editor agent.
 *
 * Deduplicates and orders the chosen frame numbers, then persists each select
 * as a JPEG under `public/generated/<threadId>/05-selects/`.
 *
 * @param options - Burst letter, extracted candidate frames, and optional threadId.
 * @returns An AI SDK `tool` instance.
 */
export function createSelectBurstFramesTool(
  options: CreateSelectBurstFramesToolOptions
) {
  const {
    burstId,
    candidates,
    maxFrameNumber = candidates.length,
    minFrameNumber = 1,
    threadId,
  } = options

  return tool({
    description:
      "Submit every sharp, on-model, distinct still for this burst (at least 1) by their 1-based candidate frame number. Call this tool exactly once.",
    execute: async ({ selects }): Promise<BurstFrameSelect[]> => {
      const valid = selects.flatMap((select) => {
        const candidate = candidates[select.frameNumber - 1]
        return candidate ? [{ candidate, caption: select.caption.trim() }] : []
      })
      const byIndex = new Map(
        valid
          .toReversed()
          .map((pick) => [pick.candidate.frameIndex, pick] as const)
      )
      const picks = [...byIndex.values()].toSorted(
        (a, b) => a.candidate.frameIndex - b.candidate.frameIndex
      )

      return Promise.all(
        picks.map(async ({ candidate, caption }) => ({
          caption,
          imageUrl: await persistGeneratedMedia({
            bytes: candidate.bytes,
            category: MediaCategory.Selects,
            extension: "jpg",
            mediaType: "image/jpeg",
            prefix: `select-${burstId.toLowerCase()}-${padTwoDigits(candidate.frameIndex + 1)}`,
            threadId,
          }),
          timestampSeconds: candidate.timestampSeconds,
        }))
      )
    },
    inputSchema: createSelectBurstFramesInputSchema(
      minFrameNumber,
      Math.max(minFrameNumber, maxFrameNumber)
    ),
  })
}

/**
 * Creates the `submitCameraReport` tool the Scene Camera Analyst calls once to
 * hand back its technical read of the scene still.
 *
 * @returns An AI SDK tool whose output is the validated {@link SceneCameraReport}.
 */
export function createSubmitCameraReportTool() {
  return tool({
    description:
      "Submit the technical Camera Report for the scene still: capture format, camera, lenses, exposure, stock or sensor, light, tone, and the paste-ready look line. Call this tool exactly once.",
    execute: async (report): Promise<SceneCameraReport> => report,
    inputSchema: submitCameraReportInputSchema,
  })
}

/**
 * Creates the `submitMoodBoardReport` tool the Scene Mood Board Analyst calls
 * once to hand back its blended visual style synthesis, per-image roles, and
 * unified Camera Report.
 *
 * @returns An AI SDK tool whose output is the validated {@link SceneMoodBoardReport}.
 */
export function createSubmitMoodBoardReportTool() {
  return tool({
    description:
      "Submit the Blended Visual Style & Camera Report for the multi-image scene mood board: per-image contributions, unified styleBlend, 4-part colorPalette, capture details, and paste-ready lookLine. Call this tool exactly once.",
    execute: async (report): Promise<SceneMoodBoardReport> => report,
    inputSchema: submitMoodBoardReportInputSchema,
  })
}

/**
 * Creates the `submitPrevizLayout` tool the Previz Layout Artist calls once to
 * hand back the floor, set pieces, placements, and shot camera.
 *
 * @returns An AI SDK tool whose output is the validated raw layout.
 */
export function createSubmitPrevizLayoutTool() {
  return tool({
    description:
      "Submit the previz layout: people count, floor size, set pieces, one placement for every listed character and prop, an extra for every other person, and the shot camera that matches the scene still. Call this tool exactly once.",
    execute: async (layout): Promise<SubmitPrevizLayoutInput> => layout,
    inputSchema: submitPrevizLayoutInputSchema,
  })
}

/**
 * Creates the `submitSceneDigestShots` tool the Burst G Scene Digest planner
 * calls once to hand back 60 ordered 0.5-second hard-cut shots.
 */
export function createSubmitSceneDigestShotsTool() {
  return tool({
    description: `Submit the ${SCENE_DIGEST_SHOT_COUNT} ordered 0.5-second hard-cut shots for Burst G (30s Scene Digest). Call this tool exactly once.`,
    execute: async ({ shots }) => shots,
    inputSchema: submitSceneDigestShotsInputSchema,
  })
}

/**
 * Creates the `submitShotList` tool the Shot List Planner calls once to hand
 * back its drafted shots, each given a stable id.
 *
 * @param options - `durationSeconds`, the total the shots must sum to.
 * @returns An AI SDK tool whose output is the validated {@link ShotListDraft}.
 */
export function createSubmitShotListTool(options: {
  durationSeconds: number
  /** Slot mode: the exact duration of each slot. The planner's own durations are ignored. */
  slotDurations?: readonly number[]
}) {
  const { durationSeconds, slotDurations } = options

  if (slotDurations) {
    return tool({
      description: `Submit the shot list: exactly ${slotDurations.length} shot${slotDurations.length === 1 ? "" : "s"}, one per slot in slot order, each with action, dialogue, camera/framing, and a durationSeconds. Call this tool exactly once.`,
      execute: async ({ shots }): Promise<ShotListDraft> => {
        if (shots.length !== slotDurations.length) {
          throw new Error(
            `Expected ${slotDurations.length} shots, one per slot, but received ${shots.length}.`
          )
        }
        return {
          shots: shots.map((shot, index) => ({
            ...shot,
            durationSeconds: slotDurations[index]!,
            id: crypto.randomUUID(),
          })),
        }
      },
      inputSchema: submitSlotShotListInputSchema,
    })
  }

  return tool({
    description:
      "Submit the shot list: 3 to 5 ordered shots, each with action, dialogue, camera/framing, and a whole-second duration of at least 3. Durations must sum to the target duration. Call this tool exactly once.",
    execute: async ({ shots }): Promise<ShotListDraft> => {
      // A model that miscounts is corrected here, not failed: the last shots
      // absorb the difference, never dropping below the minimum shot length.
      const durations = shots.map((shot) => shot.durationSeconds)
      const { adjusted } = durations.reduceRight(
        ({ adjusted, remainder }, duration) => {
          const next =
            remainder === 0
              ? duration
              : Math.max(SHOT_MIN_DURATION_SECONDS, duration + remainder)
          return {
            adjusted: [next, ...adjusted],
            remainder: remainder - (next - duration),
          }
        },
        {
          adjusted: [] as number[],
          remainder:
            durationSeconds - durations.reduce((sum, value) => sum + value, 0),
        }
      )

      return {
        shots: shots.map((shot, index) => ({
          ...shot,
          durationSeconds: adjusted[index]!,
          id: crypto.randomUUID(),
        })),
      }
    },
    inputSchema: submitShotListInputSchema,
  })
}

/** Options for creating the `proposeRevision` agent tool. */
export interface CreateProposeRevisionToolOptions {
  /** Callback invoked with the proposal once the director submits it. */
  emit?: EmitEvent<DirectorChatStreamEvent>
}

/**
 * Creates the `proposeRevision` tool the Epic Director calls in chat to show
 * the user a revision of one or both drafts. It renders nothing: the user
 * approves the proposal in the sidebar, and only then does the studio render it.
 *
 * @param options - Optional `emit`, which receives the `chat.proposal` event.
 * @returns An AI SDK `tool` instance; one instance allows one proposal per reply.
 */
export function createProposeRevisionTool(
  options: CreateProposeRevisionToolOptions
) {
  const { emit } = options
  const reply: {
    proposal?: Extract<
      DirectorChatStreamEvent,
      { type: "chat.proposal" }
    >["proposal"]
  } = {}

  return tool({
    description:
      "Show the user a proposed revision of one or both Epic Director drafts: complete new prompts for only the slots that must change. This does not render anything; the user reads the proposal and presses Render. Call this tool at most once per reply, and only after the user asked for a change or agreed to one.",
    execute: async ({ summary, videos }): Promise<string> => {
      if (reply.proposal) {
        throw new Error(
          "A proposal is already on screen for this reply. Do not propose again."
        )
      }

      const slots = new Set(videos.map((video) => video.variationNumber))
      if (slots.size !== videos.length) {
        throw new Error(
          "Each slot may appear only once in videos. Call proposeRevision again with a different variationNumber for each video."
        )
      }

      const proposal = {
        id: crypto.randomUUID(),
        summary,
        videos: videos.map((video) => ({
          ...video,
          variationNumber: video.variationNumber as DirectorVariationNumber,
        })),
      }
      reply.proposal = proposal
      emit?.({ proposal, type: "chat.proposal" })

      return "The proposal is on screen. Do not repeat the prompt. In one or two sentences, say what you changed, and tell the user they can edit the prompt and then press Render."
    },
    inputSchema: proposeRevisionInputSchema,
  })
}

/**
 * Creates the `generateFaceVariants` AI SDK tool for the Face Variation Casting Director agent.
 *
 * Emits a `casting.plan` event as soon as the agent submits its 10 specs, then
 * a `casting.variant` event as each portrait settles.
 *
 * @param options - Uploaded selfie data URI (`Image 1`) and `emit`.
 * @returns An AI SDK `tool` instance.
 */
export function createGenerateFaceVariantsTool(
  options: CreateGenerateFaceVariantsToolOptions
) {
  const {
    emit,
    propSheets = [],
    selfieDataUri,
    selfieDataUris,
    wardrobeDataUris = [],
  } = options
  const modelOption = resolveImageModelOption(options.imageModel)
  const resolvedSelfieList = normalizeSelfieInputs(
    selfieDataUri,
    selfieDataUris
  )
  const selfieSummary =
    resolvedSelfieList.length > 1
      ? `${resolvedSelfieList.length} uploaded reference photos of the same person`
      : "the uploaded selfie reference"
  const extraRefsSummary = [
    wardrobeDataUris.length > 0 ? "wardrobe reference(s)" : null,
    propSheets.length > 0 ? "character prop reference(s)" : null,
  ]
    .filter((part): part is string => Boolean(part))
    .join(" and ")

  return tool({
    description: `Generate all 10 character portrait variants using ${modelOption.longLabel} (${modelOption.endpointId}) from ${selfieSummary}${extraRefsSummary ? ` and ${extraRefsSummary}` : ""}. Call this tool exactly once with all 10 variants.`,
    execute: async (
      { coherenceNote, identityAnchor, lightLock, referenceRead, variants },
      { abortSignal }
    ): Promise<FaceVariantsBatchOutput> => {
      const labeledVariants: FaceVariantInputItem[] = [...variants]
        .toSorted((a, b) => a.variantNumber - b.variantNumber)
        .map((variant) => ({
          label: formatCharacterLabel(variant.variantNumber),
          prompt: variant.prompt,
          transformation: variant.transformation,
          variantNumber: variant.variantNumber,
          wardrobe: variant.wardrobe,
        }))

      emit?.({
        coherenceNote,
        identityAnchor,
        lightLock,
        referenceRead,
        type: "casting.plan",
        variants: labeledVariants,
      })

      const generatedVariants = await runWithConcurrency(
        labeledVariants,
        FACE_VARIANT_CONCURRENCY,
        async (variant) => {
          const result = await generateFaceVariantImage({
            abortSignal,
            imageModel: options.imageModel,
            propSheets,
            selfieDataUri: resolvedSelfieList[0]!,
            selfieDataUris: resolvedSelfieList,
            threadId: options.threadId,
            variant,
            wardrobeDataUris,
          })
          emit?.({ type: "casting.variant", variant: result })
          return result
        }
      )

      return {
        coherenceNote,
        identityAnchor,
        lightLock,
        referenceRead,
        variants: generatedVariants,
      }
    },
    inputSchema: generateFaceVariantsInputSchema,
  })
}

/**
 * Generates a 16:9 Three-Panel Body Composite character reference sheet
 * (`Body Front` headless, `Rear` full-body, `Portrait` chest-up) from a
 * selected 3:4 portrait variant on the chosen image model (Nano Banana 3,
 * Seedream 5.5, or GPT Image 2.6 Sunburst) via fal.ai.
 *
 * @param options - Selected variant details, image model, optional wardrobe images, and optional abort signal.
 * @returns Generated character sheet URL, prompt, and variant metadata.
 */
export async function generateCharacterSheet(
  options: GenerateCharacterSheetOptions
): Promise<CharacterSheetResult> {
  const {
    abortSignal,
    propSheets = [],
    referenceImageUrls = [],
    referenceMode = "supplementary",
    sceneLightingImageUrl,
    sceneLightingStyleNote,
    transformation,
    variantImageUrl,
    variantNumber,
    wardrobe,
    wardrobeImageUrls = [],
  } = options
  const label = resolveCharacterLabel(variantNumber, options.label)

  const dedupedExtraRefUrls = Array.from(
    new Set(
      referenceImageUrls.filter((url) => url && url !== variantImageUrl)
    )
  ).slice(0, MAX_REFERENCE_IMAGES)

  const [
    variantDataUri,
    extraRefDataUris,
    wardrobeDataUris,
    propDataUris,
    sceneLightingDataUri,
  ] = await Promise.all([
    resolveMediaToDataUri(variantImageUrl),
    Promise.all(dedupedExtraRefUrls.map((url) => resolveMediaToDataUri(url))),
    Promise.all(wardrobeImageUrls.map((url) => resolveMediaToDataUri(url))),
    Promise.all(propSheets.map((prop) => resolveMediaToDataUri(prop.imageUrl))),
    sceneLightingImageUrl
      ? resolveMediaToDataUri(sceneLightingImageUrl)
      : Promise.resolve(undefined),
  ])

  const uniqueExtraRefDataUris = extraRefDataUris.filter(
    (uri) => uri !== variantDataUri
  )
  const effectiveAdditionalRefs = budgetAdditionalReferenceImages({
    additionalImages: uniqueExtraRefDataUris,
    fixedImageCount:
      1 +
      wardrobeDataUris.length +
      propDataUris.length +
      (sceneLightingDataUri ? 1 : 0),
    imageModel: options.imageModel,
  })

  const prompt = buildThreePanelCharacterSheetPrompt({
    additionalReferenceImageCount: effectiveAdditionalRefs.length,
    facialWireframe: options.facialWireframe,
    hasSceneLightingRef: Boolean(sceneLightingDataUri),
    label,
    propLabels: propSheets.map((prop) => prop.label),
    referenceMode,
    sceneLightingStyleNote,
    transformation,
    wardrobe,
    wardrobeImageCount: wardrobeDataUris.length,
  })

  const { requestPayload, image } = await generateReferenceImage({
    abortSignal,
    aspectRatio: CHARACTER_SHEET_ASPECT_RATIO,
    imageHeight: CHARACTER_SHEET_HEIGHT,
    imageModel: options.imageModel,
    imageWidth: CHARACTER_SHEET_WIDTH,
    images: [
      variantDataUri,
      ...effectiveAdditionalRefs,
      ...wardrobeDataUris,
      ...propDataUris,
      ...(sceneLightingDataUri ? [sceneLightingDataUri] : []),
    ],
    outputFormat: "png",
    prompt,
    resolution: CHARACTER_SHEET_RESOLUTION,
  })

  const sheetImageUrl = await persistGeneratedMedia({
    bytes: image.uint8Array,
    category: MediaCategory.Sheets,
    extension: "png",
    requestPayload,
    mediaType: image.mediaType || "image/png",
    prefix: `sheet-variant-${padTwoDigits(variantNumber)}`,
    threadId: options.threadId,
  })

  return {
    label,
    prompt,
    sheetImageUrl,
    variantNumber,
  }
}

/** Options for synthesizing one Seed Audio 1.5 voice option clip. */
export interface GenerateVoiceOptionAudioOptions {
  /** Optional abort signal to cancel synthesis. */
  abortSignal?: AbortSignal
  /** Voice option specification authored by the Voice Designer agent. */
  option: VoiceDesignOptionInput
  /** 1-based cast slot (`1`–`21`). */
  slot: number
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/**
 * Synthesizes one character voice audition option through Seed Audio 1.5
 * (`bytedance/seed-audio-1.5/text-to-audio`) and persists the normalized MP3.
 *
 * Never throws for synthesis failures (returns `status: "error"`), but
 * re-throws when `abortSignal` is aborted.
 */
export async function generateVoiceOptionAudio(
  options: GenerateVoiceOptionAudioOptions
): Promise<VoiceDesignOption> {
  const { abortSignal, option, slot, threadId } = options
  try {
    const { audioUrl, durationSeconds } = await synthesizeSeedAudioVoice({
      abortSignal,
      optionId: option.optionId,
      prompt: option.seedAudioPrompt,
      slot,
      threadId,
    })
    return {
      ...option,
      audioUrl,
      durationSeconds,
      status: "ready",
    }
  } catch (error) {
    if (abortSignal?.aborted) {
      throw abortSignal.reason
    }
    return {
      ...option,
      error: getErrorMessage(error, "Voice audition synthesis failed."),
      status: "error",
    }
  }
}

/** Options for creating the `generateVoiceOptions` agent tool. */
export interface CreateGenerateVoiceOptionsToolOptions {
  /** Optional callback invoked with the planned options and with each clip as it settles. */
  emit?: EmitEvent<VoiceDesignStreamEvent>
  /** 1-based cast slot (`1`–`21`). */
  slot: number
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/**
 * Creates the `generateVoiceOptions` AI SDK tool for the Voice Designer agent.
 *
 * Emits a `voice.plan` event as soon as the agent submits its 3 persona-driven
 * options (`A`, `B`, `C`), then synthesizes all 3 in parallel with Seed Audio 1.5
 * and emits a `voice.option` event as each clip settles.
 */
export function createGenerateVoiceOptionsTool(
  options: CreateGenerateVoiceOptionsToolOptions
) {
  const { emit, slot, threadId } = options

  return tool({
    description:
      "Generate 3 contrasting character voice auditions (A, B, C) via Seed Audio 1.5, describing the person behind each voice rather than pitch or speed. Call this tool exactly once.",
    execute: async (
      { characterRead, options: plannedOptions },
      { abortSignal }
    ): Promise<VoiceDesignBatchOutput> => {
      const orderIndex = new Map<string, number>(
        VOICE_OPTION_IDS.map((id, index) => [id, index])
      )
      const orderedPlan = [...plannedOptions].toSorted(
        (a, b) =>
          (orderIndex.get(a.optionId) ?? 99) -
          (orderIndex.get(b.optionId) ?? 99)
      )

      emit?.({
        characterRead,
        options: orderedPlan,
        type: "voice.plan",
      })

      const settled = await runWithConcurrency(
        orderedPlan,
        VOICE_OPTIONS_CONCURRENCY,
        async (option) => {
          const result = await generateVoiceOptionAudio({
            abortSignal,
            option,
            slot,
            threadId,
          })
          emit?.({ option: result, type: "voice.option" })
          return result
        }
      )

      return {
        characterRead,
        options: settled,
      }
    },
    inputSchema: generateVoiceOptionsInputSchema,
  })
}

/** Options for building a Character Video Sheet request for fal.ai. */
export interface BuildVideoSheetRequestOptions {
  /** Clip duration in seconds (default 10). */
  durationSeconds?: number
  /** Character display label used in voice binding metadata. */
  label: string
  /** Desired output resolution (coerced to the active video model's supported tiers). */
  resolution?: BurstVideoResolution
  /** Resolved data URI (or allowlisted URL) of the character's 16:9 image sheet (`@Image1`). */
  sheetDataUri: string
  /** Video model identifier (defaults to Seedance 2.6). */
  videoModel?: VideoModelId
  /** Authored Video Sheet prompt specification. */
  videoSheet: VideoSheetInputItem
  /** Optional user-requested voice accent override for the talking close-up. */
  voiceAccent?: string
  /** Resolved MP3 data URI of the character's bound voice (`@Audio1`). */
  voiceDataUri: string
}

/**
 * Builds the fal.ai request contract for a single Character Video Sheet clip,
 * binding `@Image1` (the image sheet) and `@Audio1` (the character's voice)
 * and adapting tag syntax to the active video model.
 */
export function buildVideoSheetRequest(options: BuildVideoSheetRequestOptions) {
  const {
    durationSeconds = VIDEO_SHEET_DURATION_SECONDS,
    label,
    sheetDataUri,
    videoSheet,
    voiceAccent,
    voiceDataUri,
  } = options
  const videoModel = resolveVideoModelId(options.videoModel)
  const modelOption = resolveVideoModelOption(videoModel)
  const resolution = resolveBurstVideoResolutionForModel(
    options.resolution ?? DEFAULT_VIDEO_SHEET_RESOLUTION,
    videoModel
  )
  const captureDraftId = isBurstVideoDraftResolutionForModel(
    resolution,
    videoModel
  )

  const storedPrompt = normalizeSeedanceReferences(videoSheet.prompt, 1)
  const trimmedAccent = voiceAccent?.trim() || undefined
  const activeVoices = modelOption.supportsVoiceReferences
    ? [
        {
          audioNumber: 1,
          imageNumber: 1,
          label,
          ...(trimmedAccent ? { voiceAccent: trimmedAccent } : {}),
        },
      ]
    : []
  const promptWithVoice =
    activeVoices.length > 0
      ? applyVoiceBindings(storedPrompt, activeVoices)
      : storedPrompt
  const prompt = formatPromptForVideoModel(promptWithVoice, {
    characterImageIndices: [1],
    startImageIndex: 1,
    videoModel,
  })

  const audioUrls = modelOption.supportsVoiceReferences ? [voiceDataUri] : []
  const { aspectRatio, falOptions } = buildFalVideoProviderOptions({
    aspectRatio: VIDEO_SHEET_ASPECT_RATIO,
    audioUrls,
    draft: captureDraftId,
    durationSeconds,
    generateAudio: true,
    orderedReferenceImages: [sheetDataUri],
    resolution,
    startImageUrl: sheetDataUri,
    videoModel,
  })

  const candidateModelIds: readonly string[] =
    videoModel === "seedance-2.6"
      ? DIRECTOR_VIDEO_MODEL_IDS
      : [modelOption.endpointId]

  return {
    aspectRatio,
    audioUrls,
    candidateModelIds,
    captureDraftId,
    durationSeconds,
    falOptions,
    prompt,
    resolution,
    storedPrompt,
    videoModel,
  }
}

/** Options for rendering one Character Video Sheet clip on fal.ai. */
export interface GenerateVideoSheetClipOptions
  extends BuildVideoSheetRequestOptions {
  /** Optional abort signal to cancel rendering. */
  abortSignal?: AbortSignal
  /** 1-based cast slot (`1`–`21`). */
  slot: number
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/**
 * Generates one 16:9 split-screen Character Video Sheet clip (left: talking
 * head close-up; right: simultaneous silent full-body 360-degree turnaround &
 * signature move) with the character's voice built in.
 *
 * Never throws for generation failures (returns `status: "error"`), but
 * re-throws when `abortSignal` is aborted.
 */
export async function generateVideoSheetClip(
  options: GenerateVideoSheetClipOptions
): Promise<VideoSheetResultItem> {
  const { abortSignal, slot, threadId, videoSheet } = options
  const request = buildVideoSheetRequest(options)

  const result = await renderFalVideo({
    abortSignal,
    aspectRatio: request.aspectRatio,
    candidateModelIds: request.candidateModelIds,
    captureDraftId: request.captureDraftId,
    category: MediaCategory.VideoSheets,
    falOptions: request.falOptions,
    pollTimeoutMs: VIDEO_SHEET_POLL_TIMEOUT_MS,
    prefix: `video-sheet-${padTwoDigits(slot)}`,
    prompt: request.prompt,
    threadId,
    videoModel: request.videoModel,
  })

  if (result.videoUrl) {
    return {
      ...videoSheet,
      ...(request.captureDraftId
        ? { draftId: result.draftId, draftModelId: result.modelId }
        : {}),
      durationSeconds: request.durationSeconds,
      prompt: request.storedPrompt,
      resolution: request.resolution,
      status: "ready",
      variantNumber: slot,
      videoModel: request.videoModel,
      videoUrl: result.videoUrl,
    }
  }

  return {
    ...videoSheet,
    durationSeconds: request.durationSeconds,
    error: getErrorMessage(result.error, "Video sheet generation failed."),
    prompt: request.storedPrompt,
    resolution: request.resolution,
    status: "error",
    variantNumber: slot,
    videoModel: request.videoModel,
  }
}

/** Options for creating the `generateVideoSheet` agent tool. */
export interface CreateGenerateVideoSheetToolOptions {
  /** Target clip duration in seconds (default 10). */
  durationSeconds?: number
  /** Optional stream event emitter for plan + settled result updates. */
  emit?: EmitEvent<VideoSheetStreamEvent>
  /** Character display label. */
  label: string
  /** Desired output resolution. */
  resolution?: BurstVideoResolution
  /** Resolved data URI of the character's 16:9 image sheet. */
  sheetDataUri: string
  /** 1-based cast slot (`1`–`21`). */
  slot: number
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video model override. */
  videoModel?: VideoModelId
  /** Optional user-requested voice accent override for the talking close-up. */
  voiceAccent?: string
  /** Resolved MP3 data URI of the character's voice. */
  voiceDataUri: string
}

/**
 * Creates the `generateVideoSheet` AI SDK tool for the Character Video Sheet Director agent.
 */
export function createGenerateVideoSheetTool(
  options: CreateGenerateVideoSheetToolOptions
) {
  const {
    durationSeconds = VIDEO_SHEET_DURATION_SECONDS,
    emit,
    label,
    resolution,
    sheetDataUri,
    slot,
    threadId,
    videoModel,
    voiceAccent,
    voiceDataUri,
  } = options
  const modelOption = resolveVideoModelOption(videoModel)

  return tool({
    description: `Render one ${durationSeconds}-second 16:9 split-screen ${modelOption.longLabel} Character Video Sheet anchored to @Image1 with the character's voice bound (left half: locked talking head close-up; right half: simultaneous silent full-body 360-degree turnaround & signature move). Call this tool exactly once.`,
    execute: async (
      plan,
      { abortSignal }
    ): Promise<VideoSheetResultItem> => {
      emit?.({ plan, type: "videoSheet.plan" })

      const result = await generateVideoSheetClip({
        abortSignal,
        durationSeconds,
        label,
        resolution,
        sheetDataUri,
        slot,
        threadId,
        videoModel,
        videoSheet: plan,
        voiceAccent,
        voiceDataUri,
      })

      emit?.({ result, type: "videoSheet.result" })
      return result
    },
    inputSchema: generateVideoSheetInputSchema,
  })
}
