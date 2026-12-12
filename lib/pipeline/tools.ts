import {
  generateImage,
  experimental_generateVideo as generateVideo,
  tool,
} from "ai"

import {
  getErrorMessage,
  isNotFoundEndpointError,
  normalizeSeedanceReferences,
  padTwoDigits,
  runWithConcurrency,
} from "@/lib/utils"

import {
  BURST_VIDEO_ASPECT_RATIO,
  BURST_VIDEO_CONCURRENCY,
  BURST_VIDEO_DURATION_SECONDS,
  BURST_VIDEO_FALLBACK_MODEL_IDS,
  BURST_VIDEO_POLL_INTERVAL_MS,
  BURST_VIDEO_POLL_TIMEOUT_MS,
  type BurstVideoResolution,
  CHARACTER_SHEET_ASPECT_RATIO,
  CHARACTER_SHEET_HEIGHT,
  CHARACTER_SHEET_RESOLUTION,
  CHARACTER_SHEET_WIDTH,
  DIRECTOR_VIDEO_ASPECT_RATIO,
  DIRECTOR_VIDEO_CONCURRENCY,
  DIRECTOR_VIDEO_MODEL_IDS,
  DIRECTOR_VIDEO_POLL_TIMEOUT_MS,
  DIRECTOR_VIDEO_RESOLUTION,
  FACE_VARIANT_ASPECT_RATIO,
  FACE_VARIANT_CONCURRENCY,
  FACE_VARIANT_IMAGE_HEIGHT,
  FACE_VARIANT_IMAGE_WIDTH,
  FACE_VARIANT_RESOLUTION,
  formatCharacterLabel,
  type GeneratedMediaCategory,
  type ImageAspectRatio,
  type ImageModelId,
  type ImageOutputFormat,
  type ImageResolutionTier,
  isBurstVideoDraftResolution,
  MediaCategory,
  normalizeBurstIds,
  resolveBurstVideoResolution,
  resolveCharacterLabel,
  resolveImageModelOption,
  SEEDANCE_2_0_MAX_REFERENCE_IMAGES,
  SEEDANCE_2_0_MODEL_ID_PREFIX,
  SHOT_MIN_DURATION_SECONDS,
} from "./constants"
import type { DirectorReferenceSet } from "./director-references"
import { createRecordingFalClient, downloadFalVideo } from "./fal-client"
import type { ExtractedFrame } from "./frame-extraction"
import {
  persistFalRequestRecord,
  persistGeneratedMedia,
  resolveMediaToDataUri,
} from "./media-storage"
import type {
  BurstStreamEvent,
  CastingStreamEvent,
  DirectorChatStreamEvent,
  DirectorStreamEvent,
  EmitEvent,
} from "./events"
import {
  applyFaceVariantLightingGuardrail,
  applyFaceVariantWardrobeBinding,
  buildThreePanelCharacterSheetPrompt,
} from "./prompts"
import {
  createGenerateBurstVideosInputSchema,
  generateDirectorVideosInputSchema,
  generateFaceVariantsInputSchema,
  proposeRevisionInputSchema,
  selectBurstFramesInputSchema,
  submitCameraReportInputSchema,
  submitPrevizLayoutInputSchema,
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
  ShotListDraft,
} from "./types"
import type { SubmitPrevizLayoutInput } from "./schemas"
import { applyVoiceBindings } from "./voice-binding"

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
  /** Data URI for `@Image 1` (the uploaded 16:9 Scene Visual Still). */
  sceneStillDataUri: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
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
}

/** Options for creating the `generateFaceVariants` agent tool. */
export interface CreateGenerateFaceVariantsToolOptions {
  /** Optional callback invoked with the plan and with each portrait as it settles. */
  emit?: EmitEvent<CastingStreamEvent>
  /** Image model for the 10 portraits. Defaults to Nano Banana 3. */
  imageModel?: ImageModelId
  /** Data URI of the uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Optional resolved wardrobe reference image data URIs (`Image 2..K`). */
  wardrobeDataUris?: readonly string[]
}

/** Options for generating a single Seedance 2.5 burst clip. */
export interface GenerateBurstClipOptions {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
  /** Burst specification (id, grammar, title, prompt). */
  burst: BurstVideoInputItem
  /** Ordered reference images: `@Image 1` scene still, then character sheets, then prop sheets. */
  orderedReferenceImages: readonly string[]
  /** Output resolution for this burst clip (`480p`, `720p`, `1080p`, or `4k`). Defaults to `1080p`. */
  resolution?: BurstVideoResolution
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/** Options for generating a single Seedance 2.5 Director draft clip. */
export interface GenerateDirectorClipOptions {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
  /** Setpiece duration in seconds. */
  durationSeconds: number
  /** Save prompt files without rendering a draft. */
  promptsOnly?: boolean
  /** Sheets, stills, and voices: character sheets first, then the selected stills. */
  references: DirectorReferenceSet
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Variation specification (slot, style label, prompt). */
  video: DirectorVideoInputItem
}

/** Options for generating a single face variant portrait. */
export interface GenerateFaceVariantImageOptions {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
  /** Image model for the portrait. Defaults to Nano Banana 3. */
  imageModel?: ImageModelId
  /** Data URI of the uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Variant specification designed by the Casting Director agent. */
  variant: FaceVariantInputItem
  /** Optional resolved wardrobe reference image data URIs (`Image 2..K`). */
  wardrobeDataUris?: readonly string[]
}

/** Options for generating a single Three-Panel Body Composite character sheet. */
export interface GenerateCharacterSheetOptions extends CharacterSheetInput {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
}

/** Inputs for {@link renderSeedanceReferenceVideo}. */
interface RenderSeedanceReferenceVideoOptions {
  abortSignal?: AbortSignal
  aspectRatio:
    typeof BURST_VIDEO_ASPECT_RATIO | typeof DIRECTOR_VIDEO_ASPECT_RATIO
  candidateModelIds: readonly string[]
  /** Records the `draft_id` fal returns, for drafts that must be completed at 1080p later. */
  captureDraftId?: boolean
  category: GeneratedMediaCategory
  /** Voice files sent as `audio_urls` (`@Audio1..`). Omitted from the request when empty. */
  audioUrls?: readonly string[]
  /** Fal provider options merged on top of `aspect_ratio`, `image_urls`, and `task: "reference"`. */
  falOptions: Record<string, unknown>
  orderedReferenceImages: readonly string[]
  pollTimeoutMs: number
  prefix: string
  prompt: string
  threadId?: string
}

/**
 * Result of {@link renderSeedanceReferenceVideo}: the persisted URL (plus the
 * endpoint that rendered it and any captured `draft_id`) or the last error.
 */
type RenderSeedanceReferenceVideoResult =
  | { draftId?: string; error?: undefined; modelId: string; videoUrl: string }
  | { error: unknown; videoUrl?: undefined }

/**
 * Renders a Seedance reference-to-video clip with `experimental_generateVideo`
 * (`@ai-sdk/fal`), trying each candidate endpoint in order and moving on only
 * when the endpoint is not found. The finished clip is persisted locally.
 *
 * Re-throws when `abortSignal` is aborted; any other failure is returned.
 */
async function renderSeedanceReferenceVideo(
  options: RenderSeedanceReferenceVideoOptions
): Promise<RenderSeedanceReferenceVideoResult> {
  const {
    abortSignal,
    aspectRatio,
    audioUrls = [],
    candidateModelIds,
    captureDraftId = false,
    category,
    falOptions,
    orderedReferenceImages,
    pollTimeoutMs,
    prefix,
    prompt,
    threadId,
  } = options

  async function tryModel(
    index: number
  ): Promise<RenderSeedanceReferenceVideoResult> {
    const modelId = candidateModelIds[index]
    const fal = createRecordingFalClient()
    try {
      const { video } = await generateVideo({
        abortSignal,
        aspectRatio,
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
            aspect_ratio: aspectRatio,
            image_urls: [...orderedReferenceImages],
            ...(audioUrls.length > 0 ? { audio_urls: [...audioUrls] } : {}),
            task: "reference",
            ...falOptions,
          },
        },
      })

      const videoUrl = await persistGeneratedMedia({
        bytes: video.uint8Array,
        category,
        extension: "mp4",
        falPayload: fal.getRequestPayload(),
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
 * Resolves the fal candidate endpoints and options for a 5-second Seedance
 * burst clip. `"480p"` runs Seedance 2.5 in draft mode (`draft: true`) and
 * excludes the Seedance 2.0 fallback; Seedance 2.0 is only eligible at
 * `"720p"` within its 9-image reference ceiling.
 */
export function buildBurstVideoRequest(options: {
  orderedReferenceImageCount: number
  resolution?: BurstVideoResolution
}) {
  const resolution = resolveBurstVideoResolution(options.resolution)
  const draft = isBurstVideoDraftResolution(resolution)
  const canFallbackToSeedance20 =
    !draft &&
    options.orderedReferenceImageCount <= SEEDANCE_2_0_MAX_REFERENCE_IMAGES &&
    resolution === "720p"

  return {
    candidateModelIds: BURST_VIDEO_FALLBACK_MODEL_IDS.filter(
      (modelId) =>
        !modelId.startsWith(SEEDANCE_2_0_MODEL_ID_PREFIX) ||
        canFallbackToSeedance20
    ),
    falOptions: {
      draft,
      duration: String(BURST_VIDEO_DURATION_SECONDS),
      generate_audio: false,
      resolution,
    },
    resolution,
  }
}

/**
 * Generates a single 5-second Seedance 2.5 burst clip with
 * `experimental_generateVideo` (`@ai-sdk/fal`), falling back across
 * {@link BURST_VIDEO_FALLBACK_MODEL_IDS} when an endpoint is unavailable.
 *
 * Never throws for generation failures (returns `status: "error"`), but
 * re-throws when `abortSignal` is aborted.
 *
 * @param options - Burst spec, ordered reference images, and optional abort signal.
 * @returns The settled burst clip result.
 */
export async function generateBurstClip(
  options: GenerateBurstClipOptions
): Promise<BurstVideoResultItem> {
  const { abortSignal, burst, orderedReferenceImages } = options
  const normalizedPrompt = normalizeSeedanceReferences(
    burst.prompt,
    orderedReferenceImages.length
  )
  const { candidateModelIds, falOptions, resolution } = buildBurstVideoRequest({
    orderedReferenceImageCount: orderedReferenceImages.length,
    resolution: options.resolution,
  })

  const result = await renderSeedanceReferenceVideo({
    abortSignal,
    aspectRatio: BURST_VIDEO_ASPECT_RATIO,
    candidateModelIds,
    captureDraftId: falOptions.draft,
    category: MediaCategory.Bursts,
    falOptions,
    orderedReferenceImages,
    pollTimeoutMs: BURST_VIDEO_POLL_TIMEOUT_MS,
    prefix: `burst-${burst.burstId.toLowerCase()}`,
    prompt: normalizedPrompt,
    threadId: options.threadId,
  })

  if (result.videoUrl) {
    return {
      ...burst,
      ...(falOptions.draft
        ? { draftId: result.draftId, draftModelId: result.modelId }
        : {}),
      durationSeconds: BURST_VIDEO_DURATION_SECONDS,
      prompt: normalizedPrompt,
      resolution,
      status: "ready",
      videoUrl: result.videoUrl,
    }
  }

  return {
    ...burst,
    durationSeconds: BURST_VIDEO_DURATION_SECONDS,
    error: getErrorMessage(result.error, "Burst video generation failed."),
    prompt: normalizedPrompt,
    resolution,
    status: "error",
  }
}

/**
 * Builds the request every Director draft shares: the prompt as authored
 * (references clamped), the prompt as sent (with each voice bound to its
 * character), and the fal draft options. Both a real render and the
 * prompts-only export call this, so they cannot drift apart.
 */
function buildDirectorDraftRequest(options: {
  durationSeconds: number
  references: DirectorReferenceSet
  video: DirectorVideoInputItem
}) {
  const { durationSeconds, references, video } = options
  const { orderedReferenceImages, voices } = references

  const storedPrompt = normalizeSeedanceReferences(
    video.prompt,
    orderedReferenceImages.length
  )

  return {
    audioUrls: voices.map((voice) => voice.audioDataUri),
    falOptions: {
      draft: true,
      duration: String(durationSeconds),
      generate_audio: true,
      resolution: DIRECTOR_VIDEO_RESOLUTION,
    },
    prompt: applyVoiceBindings(storedPrompt, voices),
    storedPrompt,
  }
}

/**
 * Generates a single Seedance 2.5 Director draft (480p, `draft: true`) from the
 * character sheets and selected stills, with native audio. Every character
 * that has a voice sends it beside their sheet, bound to them in the prompt.
 * The result carries the fal `draftId` (and the endpoint that issued it)
 * needed by {@link completeDirectorDraft} to render the final 1080p clip.
 *
 * Never throws for generation failures (returns `status: "error"`), but
 * re-throws when `abortSignal` is aborted.
 *
 * @param options - Variation spec, references, duration, and optional abort signal.
 * @returns The settled Director draft result.
 */
export async function generateDirectorClip(
  options: GenerateDirectorClipOptions
): Promise<DirectorVideoResultItem> {
  const { abortSignal, durationSeconds, references, video } = options
  if (options.promptsOnly) {
    abortSignal?.throwIfAborted()
    return saveDirectorPromptRecord(options)
  }
  const request = buildDirectorDraftRequest({
    durationSeconds,
    references,
    video,
  })

  const result = await renderSeedanceReferenceVideo({
    abortSignal,
    aspectRatio: DIRECTOR_VIDEO_ASPECT_RATIO,
    audioUrls: request.audioUrls,
    candidateModelIds: DIRECTOR_VIDEO_MODEL_IDS,
    captureDraftId: true,
    category: MediaCategory.Director,
    falOptions: request.falOptions,
    orderedReferenceImages: references.orderedReferenceImages,
    pollTimeoutMs: DIRECTOR_VIDEO_POLL_TIMEOUT_MS,
    prefix: `director-v${video.variationNumber}`,
    prompt: request.prompt,
    threadId: options.threadId,
  })

  if (result.videoUrl) {
    return {
      ...video,
      draftId: result.draftId,
      draftModelId: result.modelId,
      durationSeconds,
      prompt: request.storedPrompt,
      status: "ready",
      videoUrl: result.videoUrl,
    }
  }

  return {
    ...video,
    durationSeconds,
    error: getErrorMessage(result.error, "Director draft generation failed."),
    prompt: request.storedPrompt,
    status: "error",
  }
}

/**
 * Saves the Seedance request for a Director variation as `.json` + `.txt`
 * without rendering it. The JSON mirrors the body a real draft render sends.
 */
async function saveDirectorPromptRecord(options: {
  durationSeconds: number
  references: DirectorReferenceSet
  threadId?: string
  video: DirectorVideoInputItem
}): Promise<DirectorVideoResultItem> {
  const { durationSeconds, references, video } = options
  const request = buildDirectorDraftRequest({
    durationSeconds,
    references,
    video,
  })

  try {
    const { jsonUrl, txtUrl } = await persistFalRequestRecord({
      category: MediaCategory.Director,
      payload: {
        aspect_ratio: DIRECTOR_VIDEO_ASPECT_RATIO,
        ...request.falOptions,
        image_urls: [...references.orderedReferenceImages],
        ...(request.audioUrls.length > 0
          ? { audio_urls: request.audioUrls }
          : {}),
        model: DIRECTOR_VIDEO_MODEL_IDS[0],
        prompt: request.prompt,
        task: "reference",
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
      status: "ready",
    }
  } catch (error) {
    return {
      ...video,
      durationSeconds,
      error: getErrorMessage(error, "Saving the prompt files failed."),
      prompt: request.storedPrompt,
      status: "error",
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
    falPayload: fal.getRequestPayload(),
    image,
  }
}

/**
 * Generates a single 3:4 portrait variant from the selfie reference on the
 * selected image model (Nano Banana 3 by default) and persists it locally.
 *
 * Never throws for generation failures (returns `status: "error"`), but
 * re-throws when `abortSignal` is aborted.
 *
 * @param options - Selfie data URI, variant spec, image model, and optional abort signal.
 * @returns The settled face variant result.
 */
export async function generateFaceVariantImage(
  options: GenerateFaceVariantImageOptions
): Promise<FaceVariantResultItem> {
  const { abortSignal, selfieDataUri, wardrobeDataUris = [] } = options
  const variant: FaceVariantInputItem = {
    ...options.variant,
    label: formatCharacterLabel(options.variant.variantNumber),
  }
  try {
    const promptText = applyFaceVariantLightingGuardrail(
      applyFaceVariantWardrobeBinding(variant.prompt, wardrobeDataUris.length)
    )
    const { falPayload, image } = await generateReferenceImage({
      abortSignal,
      aspectRatio: FACE_VARIANT_ASPECT_RATIO,
      imageHeight: FACE_VARIANT_IMAGE_HEIGHT,
      imageModel: options.imageModel,
      imageWidth: FACE_VARIANT_IMAGE_WIDTH,
      images: [selfieDataUri, ...wardrobeDataUris],
      outputFormat: "jpeg",
      prompt: promptText,
      resolution: FACE_VARIANT_RESOLUTION,
    })

    const imageUrl = await persistGeneratedMedia({
      bytes: image.uint8Array,
      category: MediaCategory.Variants,
      extension: "jpg",
      falPayload,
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
    sceneStillDataUri,
  } = options
  const requestedBurstIds = normalizeBurstIds(burstIds) as [
    BurstId,
    ...BurstId[],
  ]
  const orderedReferenceImages = [
    sceneStillDataUri,
    ...characterSheetDataUris,
    ...propSheetDataUris,
    ...(previzImageDataUri ? [previzImageDataUri] : []),
  ]
  const idList = requestedBurstIds.join(", ")
  const count = requestedBurstIds.length

  return tool({
    description: `Generate ${count} 5-second Seedance 2.5 Draft burst ${count === 1 ? "video" : "videos"} (${idList}) anchored to @Image 1 (Scene Visual Still), the character sheets, and any prop sheets that follow them. Call this tool exactly once.`,
    execute: async (
      { bursts },
      { abortSignal }
    ): Promise<BurstVideosBatchOutput> => {
      emit?.({
        bursts,
        type: "burst.plan",
      })

      const results = await runWithConcurrency(
        bursts,
        BURST_VIDEO_CONCURRENCY,
        async (burst) => {
          const result = await generateBurstClip({
            abortSignal,
            burst,
            orderedReferenceImages,
            resolution,
            threadId: options.threadId,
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
 * videos (continuous shot, then multi-shot cut), then a `director.video` event as each 480p draft settles.
 *
 * @param options - Ordered reference images (`@Image 1..N`), duration, and `emit`.
 * @returns An AI SDK `tool` instance.
 */
export function createGenerateDirectorVideosTool(
  options: CreateGenerateDirectorVideosToolOptions
) {
  const { durationSeconds, emit, promptsOnly, references } = options

  return tool({
    description:
      "Render the two Seedance 2.5 Epic Director videos as 480p drafts, anchored to the character sheets and selected stills: videos[0] is the continuous shot and videos[1] is the multi-shot cut. Call this tool exactly once with exactly two videos.",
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
  const { burstId, candidates, threadId } = options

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
    inputSchema: selectBurstFramesInputSchema,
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
      "Show the user a proposed revision of one or both Epic Director drafts: complete new Seedance 2.5 prompts for only the slots that must change. This does not render anything; the user reads the proposal and presses Render. Call this tool at most once per reply, and only after the user asked for a change or agreed to one.",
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
  const { emit, selfieDataUri, wardrobeDataUris = [] } = options
  const modelOption = resolveImageModelOption(options.imageModel)

  return tool({
    description: `Generate all 10 character portrait variants using ${modelOption.longLabel} (${modelOption.endpointId}) from the uploaded selfie reference${wardrobeDataUris.length > 0 ? " and wardrobe reference(s)" : ""}. Call this tool exactly once with all 10 variants.`,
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
            selfieDataUri,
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
    sceneLightingImageUrl,
    transformation,
    variantImageUrl,
    variantNumber,
    wardrobe,
    wardrobeImageUrls = [],
  } = options
  const label = resolveCharacterLabel(variantNumber, options.label)

  const [variantDataUri, wardrobeDataUris, sceneLightingDataUri] =
    await Promise.all([
      resolveMediaToDataUri(variantImageUrl),
      Promise.all(wardrobeImageUrls.map((url) => resolveMediaToDataUri(url))),
      sceneLightingImageUrl
        ? resolveMediaToDataUri(sceneLightingImageUrl)
        : Promise.resolve(undefined),
    ])
  const prompt = buildThreePanelCharacterSheetPrompt({
    facialWireframe: options.facialWireframe,
    hasSceneLightingRef: Boolean(sceneLightingDataUri),
    label,
    transformation,
    wardrobe,
    wardrobeImageCount: wardrobeDataUris.length,
  })

  const { falPayload, image } = await generateReferenceImage({
    abortSignal,
    aspectRatio: CHARACTER_SHEET_ASPECT_RATIO,
    imageHeight: CHARACTER_SHEET_HEIGHT,
    imageModel: options.imageModel,
    imageWidth: CHARACTER_SHEET_WIDTH,
    images: [
      variantDataUri,
      ...wardrobeDataUris,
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
    falPayload,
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
