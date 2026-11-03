import {
  createDownload,
  generateImage,
  experimental_generateVideo as generateVideo,
  tool,
} from "ai"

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
  MAX_VIDEO_DOWNLOAD_BYTES,
} from "./constants"
import {
  falClient,
  persistGeneratedMedia,
  resolveMediaToDataUri,
  runWithConcurrency,
} from "./media-storage"
import { buildThreePanelCharacterSheetPrompt } from "./prompts"
import {
  generateBurstVideosInputSchema,
  type GenerateBurstVideosInput,
  generateFaceVariantsInputSchema,
  type GenerateFaceVariantsInput,
} from "./schemas"
import type {
  BurstVideoResultItem,
  BurstVideosBatchOutput,
  CharacterSheetInput,
  CharacterSheetResult,
  FaceVariantResultItem,
  FaceVariantsBatchOutput,
} from "./types"

const downloadVideo = createDownload({ maxBytes: MAX_VIDEO_DOWNLOAD_BYTES })

/** Options for creating the `generateBurstVideos` agent tool. */
export interface CreateGenerateBurstVideosToolOptions {
  /** Ordered data URIs for `@Image 2..N` (the generated Three-Panel Body Composite character sheets). */
  characterSheetDataUris: readonly string[]
  /** Data URI for `@Image 1` (the uploaded 16:9 Scene Visual Still). */
  sceneStillDataUri: string
}

/** Options for creating the `generateFaceVariants` agent tool. */
export interface CreateGenerateFaceVariantsToolOptions {
  /** Data URI of the uploaded user selfie (`Image 1`). */
  selfieDataUri: string
}

/** Options for generating a single Three-Panel Body Composite character sheet. */
export interface GenerateCharacterSheetOptions extends CharacterSheetInput {
  /** Optional abort signal to cancel the generation request. */
  abortSignal?: AbortSignal
}

/**
 * Normalizes `@Image N` / `@ImageN` tags in a Seedance 2.5 prompt so that
 * indices never exceed the number of attached reference images.
 */
function normalizeSeedanceImageReferences(
  prompt: string,
  availableImages: number
): string {
  return prompt.replace(/@Image\s*(\d+)/gi, (_match, rawIndex: string) => {
    const parsed = Number.parseInt(rawIndex, 10)
    if (!Number.isFinite(parsed) || parsed <= 1) {
      return "@Image1"
    }
    const clamped = Math.min(parsed, Math.max(1, availableImages))
    return `@Image${clamped}`
  })
}

/**
 * Returns true when an API error indicates a missing/unknown fal model endpoint.
 */
function isNotFoundEndpointError(error: unknown): boolean {
  return /\bnot found\b|\b404\b/i.test(String(error))
}

/**
 * Creates the `generateBurstVideos` AI SDK tool for the Burst Shooting Director agent.
 *
 * Calls `experimental_generateVideo` with `@ai-sdk/fal` (`bytedance/seedance-2.5/reference-to-video`)
 * across all six 5-second burst prompts (`Burst A` through `Burst F`).
 *
 * @param options - Scene still data URI (`@Image 1`) and character sheet data URIs (`@Image 2..N`).
 * @returns An AI SDK `tool` instance.
 */
export function createGenerateBurstVideosTool(
  options: CreateGenerateBurstVideosToolOptions
) {
  const { characterSheetDataUris, sceneStillDataUri } = options
  const orderedReferenceImages = [sceneStillDataUri, ...characterSheetDataUris]

  async function generateSingleBurstClip(
    burst: GenerateBurstVideosInput["bursts"][number],
    abortSignal?: AbortSignal
  ): Promise<BurstVideoResultItem> {
    const normalizedPrompt = normalizeSeedanceImageReferences(
      burst.prompt,
      orderedReferenceImages.length
    )

    let lastError: unknown

    for (
      let modelIndex = 0;
      modelIndex < BURST_VIDEO_FALLBACK_MODEL_IDS.length;
      modelIndex += 1
    ) {
      const modelId = BURST_VIDEO_FALLBACK_MODEL_IDS[modelIndex]
      try {
        const { video } = await generateVideo({
          abortSignal,
          aspectRatio: BURST_VIDEO_ASPECT_RATIO,
          download: downloadVideo,
          duration: BURST_VIDEO_DURATION_SECONDS,
          generateAudio: true,
          inputReferences: orderedReferenceImages,
          model: falClient.video(modelId),
          poll: {
            intervalMs: BURST_VIDEO_POLL_INTERVAL_MS,
            timeoutMs: BURST_VIDEO_POLL_TIMEOUT_MS,
          },
          prompt: {
            image: sceneStillDataUri,
            text: normalizedPrompt,
          },
          providerOptions: {
            fal: {
              aspect_ratio: BURST_VIDEO_ASPECT_RATIO,
              draft: true,
              duration: BURST_VIDEO_DURATION_SECONDS,
              generate_audio: true,
              image_url: sceneStillDataUri,
              image_urls: orderedReferenceImages,
              pollIntervalMs: BURST_VIDEO_POLL_INTERVAL_MS,
              pollTimeoutMs: BURST_VIDEO_POLL_TIMEOUT_MS,
              resolution: BURST_VIDEO_RESOLUTION,
            },
          },
        })

        const videoUrl = await persistGeneratedMedia({
          bytes: video.uint8Array,
          category: "bursts",
          extension: "mp4",
          mediaType: video.mediaType || "video/mp4",
          prefix: `burst-${burst.burstId.toLowerCase()}`,
        })

        return {
          ...burst,
          durationSeconds: BURST_VIDEO_DURATION_SECONDS,
          prompt: normalizedPrompt,
          success: true,
          videoUrl,
        }
      } catch (error) {
        if (abortSignal?.aborted) {
          throw abortSignal.reason
        }
        lastError = error
        const hasFallback =
          modelIndex < BURST_VIDEO_FALLBACK_MODEL_IDS.length - 1
        if (!hasFallback || !isNotFoundEndpointError(error)) {
          break
        }
      }
    }

    return {
      ...burst,
      durationSeconds: BURST_VIDEO_DURATION_SECONDS,
      error: lastError instanceof Error ? lastError.message : String(lastError),
      prompt: normalizedPrompt,
      success: false,
    }
  }

  return tool({
    description:
      "Generate six 5-second Seedance 2.5 Draft burst videos (Burst A through Burst F) anchored to @Image 1 (Scene Visual Still) and @Image 2+ (Character Sheets). Call this tool exactly once.",
    execute: async (
      { blockingDiagram, bursts, runOrder, sceneLock },
      { abortSignal }
    ): Promise<BurstVideosBatchOutput> => {
      const results = await runWithConcurrency(
        bursts,
        BURST_VIDEO_CONCURRENCY,
        (burst) => generateSingleBurstClip(burst, abortSignal)
      )

      return {
        blockingDiagram: blockingDiagram || "Blocking Diagram: skipped.",
        bursts: results,
        runOrder,
        sceneLock,
      }
    },
    inputSchema: generateBurstVideosInputSchema,
  })
}

/**
 * Creates the `generateFaceVariants` AI SDK tool for the Face Variation Casting Director agent.
 *
 * Calls `generateImage` with `@ai-sdk/fal` (`fal-ai/nano-banana-pro/edit`) in `3:4` aspect
 * ratio at `2K` resolution for all 10 character variants.
 *
 * @param options - Uploaded selfie data URI (`Image 1`).
 * @returns An AI SDK `tool` instance.
 */
export function createGenerateFaceVariantsTool(
  options: CreateGenerateFaceVariantsToolOptions
) {
  const { selfieDataUri } = options

  async function generateSingleFaceVariant(
    variant: GenerateFaceVariantsInput["variants"][number],
    abortSignal?: AbortSignal
  ): Promise<FaceVariantResultItem> {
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
        category: "variants",
        extension: "jpg",
        mediaType: image.mediaType || "image/jpeg",
        prefix: `variant-${String(variant.variantNumber).padStart(2, "0")}`,
      })

      return {
        ...variant,
        imageUrl,
        success: true,
      }
    } catch (error) {
      if (abortSignal?.aborted) {
        throw abortSignal.reason
      }
      return {
        ...variant,
        error: error instanceof Error ? error.message : String(error),
        success: false,
      }
    }
  }

  return tool({
    description:
      "Generate all 10 character portrait variants using Nano Banana Pro (fal-ai/nano-banana-pro/edit) from the uploaded selfie reference. Call this tool exactly once with all 10 variants.",
    execute: async (
      { coherenceNote, identityAnchor, referenceRead, variants },
      { abortSignal }
    ): Promise<FaceVariantsBatchOutput> => {
      const sortedVariants = [...variants].sort(
        (a, b) => a.variantNumber - b.variantNumber
      )

      const generatedVariants = await runWithConcurrency(
        sortedVariants,
        FACE_VARIANT_CONCURRENCY,
        (variant) => generateSingleFaceVariant(variant, abortSignal)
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
    label,
    transformation,
    variantImageUrl,
    variantNumber,
    wardrobe,
  } = options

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
    category: "sheets",
    extension: "png",
    mediaType: image.mediaType || "image/png",
    prefix: `sheet-variant-${String(variantNumber).padStart(2, "0")}`,
  })

  return {
    label,
    prompt,
    sheetImageUrl,
    variantNumber,
  }
}
