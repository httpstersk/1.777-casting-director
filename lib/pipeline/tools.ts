import {
  createDownload,
  generateImage,
  experimental_generateVideo as generateVideo,
  tool,
} from "ai"

import {
  getErrorMessage,
  isNotFoundEndpointError,
  normalizeSeedanceImageReferences,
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
  BURST_VIDEO_RESOLUTION,
  CHARACTER_SHEET_HEIGHT,
  CHARACTER_SHEET_MODEL_ID,
  CHARACTER_SHEET_QUALITY,
  CHARACTER_SHEET_WIDTH,
  FACE_VARIANT_ASPECT_RATIO,
  FACE_VARIANT_CONCURRENCY,
  FACE_VARIANT_MODEL_ID,
  FACE_VARIANT_RESOLUTION,
  formatCharacterLabel,
  MAX_FRAME_SELECTS,
  MAX_VIDEO_DOWNLOAD_BYTES,
  MediaCategory,
  SEEDANCE_2_0_MAX_REFERENCE_IMAGES,
  SEEDANCE_2_0_MODEL_ID_PREFIX,
} from "./constants"
import { falClient } from "./fal-client"
import type { ExtractedFrame } from "./frame-extraction"
import { persistGeneratedMedia, resolveMediaToDataUri } from "./media-storage"
import type { BurstStreamEvent, CastingStreamEvent, EmitEvent } from "./events"
import { buildThreePanelCharacterSheetPrompt } from "./prompts"
import {
  generateBurstVideosInputSchema,
  generateFaceVariantsInputSchema,
  selectBurstFramesInputSchema,
} from "./schemas"
import type {
  BurstFrameSelect,
  BurstId,
  BurstVideoInputItem,
  BurstVideoResultItem,
  BurstVideosBatchOutput,
  CharacterSheetInput,
  CharacterSheetResult,
  FaceVariantInputItem,
  FaceVariantResultItem,
  FaceVariantsBatchOutput,
} from "./types"

const downloadVideo = createDownload({ maxBytes: MAX_VIDEO_DOWNLOAD_BYTES })

/** Options for creating the `generateBurstVideos` agent tool. */
export interface CreateGenerateBurstVideosToolOptions {
  /** Ordered data URIs for `@Image 2..N` (the generated Three-Panel Body Composite character sheets). */
  characterSheetDataUris: readonly string[]
  /** Optional callback invoked with the plan and with each clip as it settles. */
  emit?: EmitEvent<BurstStreamEvent>
  /** Ordered data URIs for the included prop sheets, appended after the character sheets. */
  propSheetDataUris?: readonly string[]
  /** Data URI for `@Image 1` (the uploaded 16:9 Scene Visual Still). */
  sceneStillDataUri: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/** Options for creating the `generateFaceVariants` agent tool. */
export interface CreateGenerateFaceVariantsToolOptions {
  /** Optional callback invoked with the plan and with each portrait as it settles. */
  emit?: EmitEvent<CastingStreamEvent>
  /** Data URI of the uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/** Options for generating a single Seedance 2.5 burst clip. */
export interface GenerateBurstClipOptions {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
  /** Burst specification (id, grammar, title, prompt). */
  burst: BurstVideoInputItem
  /** Ordered reference images: `@Image 1` scene still, then character sheets, then prop sheets. */
  orderedReferenceImages: readonly string[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/** Options for generating a single Nano Banana Pro face variant. */
export interface GenerateFaceVariantImageOptions {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
  /** Data URI of the uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Variant specification designed by the Casting Director agent. */
  variant: FaceVariantInputItem
}

/** Options for generating a single Three-Panel Body Composite character sheet. */
export interface GenerateCharacterSheetOptions extends CharacterSheetInput {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
}

/**
 * Generates a single 5-second Seedance 2.5 Draft burst clip with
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
  const normalizedPrompt = normalizeSeedanceImageReferences(
    burst.prompt,
    orderedReferenceImages.length
  )

  let lastError: unknown

  const candidateModelIds = BURST_VIDEO_FALLBACK_MODEL_IDS.filter(
    (modelId) =>
      !modelId.startsWith(SEEDANCE_2_0_MODEL_ID_PREFIX) ||
      orderedReferenceImages.length <= SEEDANCE_2_0_MAX_REFERENCE_IMAGES
  )

  for (
    let modelIndex = 0;
    modelIndex < candidateModelIds.length;
    modelIndex += 1
  ) {
    const modelId = candidateModelIds[modelIndex]
    try {
      const { video } = await generateVideo({
        abortSignal,
        aspectRatio: BURST_VIDEO_ASPECT_RATIO,
        download: downloadVideo,
        model: falClient.video(modelId),
        poll: {
          intervalMs: BURST_VIDEO_POLL_INTERVAL_MS,
          timeoutMs: BURST_VIDEO_POLL_TIMEOUT_MS,
        },
        prompt: normalizedPrompt,
        providerOptions: {
          fal: {
            aspect_ratio: BURST_VIDEO_ASPECT_RATIO,
            draft: false,
            duration: String(BURST_VIDEO_DURATION_SECONDS),
            generate_audio: false,
            image_urls: [...orderedReferenceImages],
            resolution: BURST_VIDEO_RESOLUTION,
            task: "reference",
          },
        },
      })

      const videoUrl = await persistGeneratedMedia({
        bytes: video.uint8Array,
        category: MediaCategory.Bursts,
        extension: "mp4",
        mediaType: video.mediaType || "video/mp4",
        prefix: `burst-${burst.burstId.toLowerCase()}`,
        threadId: options.threadId,
      })

      return {
        ...burst,
        durationSeconds: BURST_VIDEO_DURATION_SECONDS,
        prompt: normalizedPrompt,
        status: "ready",
        videoUrl,
      }
    } catch (error) {
      if (abortSignal?.aborted) {
        throw abortSignal.reason
      }
      lastError = error
      const hasFallback = modelIndex < candidateModelIds.length - 1
      if (!hasFallback || !isNotFoundEndpointError(error)) {
        break
      }
    }
  }

  return {
    ...burst,
    durationSeconds: BURST_VIDEO_DURATION_SECONDS,
    error: getErrorMessage(lastError, "Burst video generation failed."),
    prompt: normalizedPrompt,
    status: "error",
  }
}

/**
 * Generates a single 3:4 Nano Banana Pro (`fal-ai/nano-banana-pro/edit`)
 * portrait variant from the selfie reference and persists it locally.
 *
 * Never throws for generation failures (returns `status: "error"`), but
 * re-throws when `abortSignal` is aborted.
 *
 * @param options - Selfie data URI, variant spec, and optional abort signal.
 * @returns The settled face variant result.
 */
export async function generateFaceVariantImage(
  options: GenerateFaceVariantImageOptions
): Promise<FaceVariantResultItem> {
  const { abortSignal, selfieDataUri } = options
  const variant: FaceVariantInputItem = {
    ...options.variant,
    label: formatCharacterLabel(options.variant.variantNumber),
  }
  try {
    const { image } = await generateImage({
      abortSignal,
      model: falClient.image(FACE_VARIANT_MODEL_ID),
      prompt: {
        images: [selfieDataUri],
        text: variant.prompt,
      },
      providerOptions: {
        fal: {
          aspect_ratio: FACE_VARIANT_ASPECT_RATIO,
          image_urls: [selfieDataUri],
          resolution: FACE_VARIANT_RESOLUTION,
          useMultipleImages: true,
        },
      },
    })

    const imageUrl = await persistGeneratedMedia({
      bytes: image.uint8Array,
      category: MediaCategory.Variants,
      extension: "jpg",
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
 * `burst.video` event as each of the six clips (`Burst A`–`Burst F`) settles.
 *
 * @param options - Scene still data URI (`@Image 1`), character sheet data URIs (`@Image 2..N`), optional prop sheet data URIs, and `emit`.
 * @returns An AI SDK `tool` instance.
 */
export function createGenerateBurstVideosTool(
  options: CreateGenerateBurstVideosToolOptions
) {
  const {
    characterSheetDataUris,
    emit,
    propSheetDataUris = [],
    sceneStillDataUri,
  } = options
  const orderedReferenceImages = [
    sceneStillDataUri,
    ...characterSheetDataUris,
    ...propSheetDataUris,
  ]

  return tool({
    description:
      "Generate six 5-second Seedance 2.5 Draft burst videos (Burst A through Burst F) anchored to @Image 1 (Scene Visual Still), the character sheets, and any prop sheets that follow them. Call this tool exactly once.",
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
    inputSchema: generateBurstVideosInputSchema,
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
    description: `Submit between 1 and ${MAX_FRAME_SELECTS} selected stills for this burst by their 1-based candidate frame number. Call this tool exactly once.`,
    execute: async ({ selects }): Promise<BurstFrameSelect[]> => {
      const seenIndexes = new Set<number>()
      const picks = selects
        .map((select) => ({
          candidate: candidates[select.frameNumber - 1],
          caption: select.caption.trim(),
        }))
        .filter(
          (pick): pick is { candidate: ExtractedFrame; caption: string } => {
            if (!pick.candidate || seenIndexes.has(pick.candidate.frameIndex)) {
              return false
            }
            seenIndexes.add(pick.candidate.frameIndex)
            return true
          }
        )
        .sort((a, b) => a.candidate.frameIndex - b.candidate.frameIndex)
        .slice(0, MAX_FRAME_SELECTS)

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
 * Creates the `generateFaceVariants` AI SDK tool for the Face Variation Casting Director agent.
 *
 * Emits a `casting.plan` event as soon as the agent submits its 10 specs, then
 * a `casting.variant` event as each Nano Banana Pro portrait settles.
 *
 * @param options - Uploaded selfie data URI (`Image 1`) and `emit`.
 * @returns An AI SDK `tool` instance.
 */
export function createGenerateFaceVariantsTool(
  options: CreateGenerateFaceVariantsToolOptions
) {
  const { emit, selfieDataUri } = options

  return tool({
    description:
      "Generate all 10 character portrait variants using Nano Banana Pro (fal-ai/nano-banana-pro/edit) from the uploaded selfie reference. Call this tool exactly once with all 10 variants.",
    execute: async (
      { coherenceNote, identityAnchor, referenceRead, variants },
      { abortSignal }
    ): Promise<FaceVariantsBatchOutput> => {
      const labeledVariants: FaceVariantInputItem[] = [...variants]
        .sort((a, b) => a.variantNumber - b.variantNumber)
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
            selfieDataUri,
            threadId: options.threadId,
            variant,
          })
          emit?.({ type: "casting.variant", variant: result })
          return result
        }
      )

      return {
        coherenceNote,
        identityAnchor,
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
 * selected 3:4 portrait variant using GPT Image 2.5 Sunburst on fal.ai
 * (`openai/gpt-image-2.5/sunburst/edit`).
 *
 * @param options - Selected variant details and optional abort signal.
 * @returns Generated character sheet URL, prompt, and variant metadata.
 */
export async function generateCharacterSheetWithSunburst(
  options: GenerateCharacterSheetOptions
): Promise<CharacterSheetResult> {
  const {
    abortSignal,
    transformation,
    variantImageUrl,
    variantNumber,
    wardrobe,
  } = options
  const label = formatCharacterLabel(variantNumber)

  const variantDataUri = await resolveMediaToDataUri(variantImageUrl)
  const prompt = buildThreePanelCharacterSheetPrompt({
    label,
    transformation,
    wardrobe,
  })

  const { image } = await generateImage({
    abortSignal,
    model: falClient.image(CHARACTER_SHEET_MODEL_ID),
    prompt: {
      images: [variantDataUri],
      text: prompt,
    },
    providerOptions: {
      fal: {
        image_size: {
          height: CHARACTER_SHEET_HEIGHT,
          width: CHARACTER_SHEET_WIDTH,
        },
        image_url: variantDataUri,
        image_urls: [variantDataUri],
        quality: CHARACTER_SHEET_QUALITY,
      },
    },
  })

  const sheetImageUrl = await persistGeneratedMedia({
    bytes: image.uint8Array,
    category: MediaCategory.Sheets,
    extension: "png",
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
