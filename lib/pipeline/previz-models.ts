import {
  BURST_VIDEO_POLL_INTERVAL_MS,
  type ImageModelId,
  MediaCategory,
  PREVIZ_FRONT_IMAGE_ASPECT_RATIO,
  PREVIZ_FRONT_IMAGE_HEIGHT,
  PREVIZ_FRONT_IMAGE_RESOLUTION,
  PREVIZ_FRONT_IMAGE_WIDTH,
  PREVIZ_MODEL_ENDPOINT,
  PREVIZ_MODEL_FACE_COUNT,
  PREVIZ_MODEL_POLL_TIMEOUT_MS,
} from "./constants"
import {
  downloadAllowedFalBytes,
  downloadFalMedia,
  runFalQueueJob,
} from "./fal-client"
import { getActiveMediaProvider } from "./providers/context"
import { assertCapability } from "./providers/guard"
import { generateProviderMesh } from "./providers/media"
import { MEDIA_PROVIDERS } from "./providers/provider-ids"
import { persistGeneratedMedia, resolveMediaToDataUri } from "./media-storage"
import { buildPrevizFrontImagePrompt } from "./prompts"
import { generateReferenceImage } from "./tools"

/** Binary glTF files start with the ASCII bytes `glTF`. */
const GLB_MAGIC = [0x67, 0x6c, 0x54, 0x46]

/** Options for {@link buildPrevizModel}. */
export interface BuildPrevizModelOptions {
  /** Optional abort signal to cancel the build. */
  abortSignal?: AbortSignal
  /** Image model that renders the character's full-body front view. */
  imageModel?: ImageModelId
  /** `character` sheets are first rendered to a full-body front view; `prop` images are meshed as they are. */
  kind: "character" | "prop"
  /** Character name or prop label. */
  label: string
  /** Character sheet or prop image URL or data URI. */
  sourceImageUrl: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

interface FalImageTo3dResultPayload {
  model_glb?: { url?: string }
  model_urls?: { glb?: { url?: string } | string }
}

/** Renders one full-body front view of a character from its sheet, returning it as a data URI. */
async function renderCharacterFrontImage(options: {
  abortSignal?: AbortSignal
  imageModel?: ImageModelId
  label: string
  sheetDataUri: string
  threadId?: string
}): Promise<string> {
  const { abortSignal, imageModel, label, sheetDataUri, threadId } = options
  const { requestPayload, image } = await generateReferenceImage({
    abortSignal,
    aspectRatio: PREVIZ_FRONT_IMAGE_ASPECT_RATIO,
    imageHeight: PREVIZ_FRONT_IMAGE_HEIGHT,
    imageModel,
    imageWidth: PREVIZ_FRONT_IMAGE_WIDTH,
    images: [sheetDataUri],
    outputFormat: "png",
    prompt: buildPrevizFrontImagePrompt(label),
    resolution: PREVIZ_FRONT_IMAGE_RESOLUTION,
  })

  const mediaType = image.mediaType || "image/png"
  await persistGeneratedMedia({
    bytes: image.uint8Array,
    category: MediaCategory.Previz,
    extension: mediaType.includes("jpeg") ? "jpg" : "png",
    requestPayload,
    mediaType,
    prefix: `previz-front-${label}`,
    threadId,
  })
  return `data:${mediaType};base64,${Buffer.from(image.uint8Array).toString("base64")}`
}

function readGlbUrl(result: FalImageTo3dResultPayload): string | undefined {
  const fromUrls = result.model_urls?.glb
  return (
    result.model_glb?.url ??
    (typeof fromUrls === "string" ? fromUrls : fromUrls?.url)
  )
}

function assertGlbBytes(
  bytes: Uint8Array,
  providerLabel: string
): Uint8Array {
  if (!GLB_MAGIC.every((byte, index) => bytes[index] === byte)) {
    throw new Error(`${providerLabel} returned a file that is not a GLB model.`)
  }
  return bytes
}

/** Downloads a GLB with a hard size cap and checks it really is binary glTF. */
async function downloadGlb(
  url: string,
  abortSignal?: AbortSignal
): Promise<Uint8Array> {
  const bytes = await downloadAllowedFalBytes({
    abortSignal,
    downloader: downloadFalMedia,
    url,
  })
  return assertGlbBytes(bytes, "fal.ai")
}

/**
 * Builds one low-poly GLB from a character sheet or prop image through fal's
 * Hunyuan3D image-to-3D endpoint and persists it under the thread's Previz folder.
 *
 * Characters first get a full-body front render, because a sheet's front panel
 * is headless. Calls the queue directly, like the draft completion, so the API
 * key only ever goes to `queue.fal.run`. Throws on any failure.
 *
 * @param options - Subject kind, label, source image, and file naming context.
 * @returns The local `/generated/...` URL of the GLB.
 */
export async function buildPrevizModel(
  options: BuildPrevizModelOptions
): Promise<{ modelUrl: string }> {
  assertCapability("previzMesh", "3D mesh generation")
  const { abortSignal, imageModel, kind, label, sourceImageUrl, threadId } =
    options

  const sourceDataUri = await resolveMediaToDataUri(sourceImageUrl)
  const inputImage =
    kind === "character"
      ? await renderCharacterFrontImage({
          abortSignal,
          imageModel,
          label,
          sheetDataUri: sourceDataUri,
          threadId,
        })
      : sourceDataUri

  const provider = getActiveMediaProvider()
  if (provider !== "fal") {
    const generated = await generateProviderMesh({
      abortSignal,
      pollIntervalMs: BURST_VIDEO_POLL_INTERVAL_MS,
      provider,
      request: {
        enablePbr: false,
        faceCount: PREVIZ_MODEL_FACE_COUNT,
        inputImage,
      },
      timeoutMs: PREVIZ_MODEL_POLL_TIMEOUT_MS,
    })
    const bytes = assertGlbBytes(generated.bytes, MEDIA_PROVIDERS[provider].label)
    const modelUrl = await persistGeneratedMedia({
      bytes,
      category: MediaCategory.Previz,
      extension: "glb",
      mediaType: "model/gltf-binary",
      prefix: `previz-${kind}-${label}`,
      requestPayload: generated.requestPayload,
      threadId,
    })
    return { modelUrl }
  }

  const payload = {
    enable_pbr: false,
    face_count: PREVIZ_MODEL_FACE_COUNT,
    generate_type: "LowPoly",
    input_image_url: inputImage,
  }
  const result = await runFalQueueJob<FalImageTo3dResultPayload>({
    abortSignal,
    endpoint: PREVIZ_MODEL_ENDPOINT,
    failureMessage: "3D model generation failed.",
    label: "the 3D model",
    payload,
    pollIntervalMs: BURST_VIDEO_POLL_INTERVAL_MS,
    timeoutMs: PREVIZ_MODEL_POLL_TIMEOUT_MS,
  })
  const glbUrl = readGlbUrl(result)
  if (!glbUrl) throw new Error("fal.ai returned no 3D model.")

  const bytes = await downloadGlb(glbUrl, abortSignal)
  const modelUrl = await persistGeneratedMedia({
    bytes,
    category: MediaCategory.Previz,
    extension: "glb",
    requestPayload: { ...payload, input_image_url: "[input image]" },
    mediaType: "model/gltf-binary",
    prefix: `previz-${kind}-${label}`,
    threadId,
  })
  return { modelUrl }
}
