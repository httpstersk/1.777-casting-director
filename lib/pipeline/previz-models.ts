import {
  BURST_VIDEO_POLL_INTERVAL_MS,
  type ImageModelId,
  MAX_PERSISTED_MEDIA_BYTES,
  MediaCategory,
  PREVIZ_FRONT_IMAGE_ASPECT_RATIO,
  PREVIZ_FRONT_IMAGE_HEIGHT,
  PREVIZ_FRONT_IMAGE_RESOLUTION,
  PREVIZ_FRONT_IMAGE_WIDTH,
  PREVIZ_MODEL_ENDPOINT,
  PREVIZ_MODEL_FACE_COUNT,
  PREVIZ_MODEL_POLL_TIMEOUT_MS,
} from "./constants"
import { getFalApiKey, readFalQueueErrorMessage } from "./fal-client"
import { assertCapability } from "./providers/guard"
import { assertAllowedRemoteMediaUrl } from "./media-security"
import { persistGeneratedMedia, resolveMediaToDataUri } from "./media-storage"
import { buildPrevizFrontImagePrompt } from "./prompts"
import { generateReferenceImage } from "./tools"

const FAL_QUEUE_ORIGIN = "https://queue.fal.run"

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

interface FalQueueSubmitPayload {
  response_url?: string
  status_url?: string
}

interface FalQueueStatusPayload {
  error?: string
  status?: string
}

interface FalImageTo3dResultPayload {
  model_glb?: { url?: string }
  model_urls?: { glb?: { url?: string } | string }
}

function assertFalQueueUrl(url: string | undefined, label: string): string {
  if (!url || new URL(url).origin !== FAL_QUEUE_ORIGIN) {
    throw new Error(`fal.ai returned an unexpected ${label}.`)
  }
  return url
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason)
      return
    }
    function onAbort() {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    signal?.addEventListener("abort", onAbort, { once: true })
  })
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
  const frontUrl = await persistGeneratedMedia({
    bytes: image.uint8Array,
    category: MediaCategory.Previz,
    extension: mediaType.includes("jpeg") ? "jpg" : "png",
    requestPayload,
    mediaType,
    prefix: `previz-front-${label}`,
    threadId,
  })
  return resolveMediaToDataUri(frontUrl)
}

/** Polls a queue `status_url` until the request completes. */
async function waitForQueueCompletion(options: {
  abortSignal?: AbortSignal
  headers: Record<string, string>
  statusUrl: string
}): Promise<void> {
  const { abortSignal, headers, statusUrl } = options
  const deadline = Date.now() + PREVIZ_MODEL_POLL_TIMEOUT_MS

  for (;;) {
    const response = await fetch(statusUrl, { headers, signal: abortSignal })
    if (!response.ok) throw new Error(await readFalQueueErrorMessage(response))

    const status = (await response.json()) as FalQueueStatusPayload
    if (status.status === "COMPLETED") {
      if (status.error) throw new Error(status.error)
      return
    }
    if (status.status === "FAILED" || status.status === "CANCELLED") {
      throw new Error(status.error?.trim() || "3D model generation failed.")
    }
    if (Date.now() >= deadline) {
      throw new Error("Timed out waiting for the 3D model.")
    }
    await sleep(BURST_VIDEO_POLL_INTERVAL_MS, abortSignal)
  }
}

function readGlbUrl(result: FalImageTo3dResultPayload): string | undefined {
  const fromUrls = result.model_urls?.glb
  return (
    result.model_glb?.url ??
    (typeof fromUrls === "string" ? fromUrls : fromUrls?.url)
  )
}

/** Downloads a GLB with a hard size cap and checks it really is binary glTF. */
async function downloadGlb(
  url: string,
  abortSignal?: AbortSignal
): Promise<Uint8Array> {
  assertAllowedRemoteMediaUrl(url)
  const response = await fetch(url, { signal: abortSignal })
  if (!response.ok) {
    throw new Error(`Could not download the 3D model (${response.status}).`)
  }
  const declared = Number(response.headers.get("content-length"))
  if (declared > MAX_PERSISTED_MEDIA_BYTES) {
    throw new Error("The 3D model is too large.")
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.length > MAX_PERSISTED_MEDIA_BYTES) {
    throw new Error("The 3D model is too large.")
  }
  if (!GLB_MAGIC.every((byte, index) => bytes[index] === byte)) {
    throw new Error("fal.ai returned a file that is not a GLB model.")
  }
  return bytes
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

  const authorization = { Authorization: `Key ${getFalApiKey()}` }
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

  const payload = {
    enable_pbr: false,
    face_count: PREVIZ_MODEL_FACE_COUNT,
    generate_type: "LowPoly",
    input_image_url: inputImage,
  }
  const submitResponse = await fetch(`${FAL_QUEUE_ORIGIN}/${PREVIZ_MODEL_ENDPOINT}`, {
    body: JSON.stringify(payload),
    headers: { ...authorization, "Content-Type": "application/json" },
    method: "POST",
    signal: abortSignal,
  })
  if (!submitResponse.ok) {
    throw new Error(await readFalQueueErrorMessage(submitResponse))
  }

  const submitted = (await submitResponse.json()) as FalQueueSubmitPayload
  const statusUrl = assertFalQueueUrl(submitted.status_url, "status URL")
  const responseUrl = assertFalQueueUrl(submitted.response_url, "result URL")

  await waitForQueueCompletion({
    abortSignal,
    headers: authorization,
    statusUrl,
  })

  const resultResponse = await fetch(responseUrl, {
    headers: authorization,
    signal: abortSignal,
  })
  if (!resultResponse.ok) {
    throw new Error(await readFalQueueErrorMessage(resultResponse))
  }
  const glbUrl = readGlbUrl(
    (await resultResponse.json()) as FalImageTo3dResultPayload
  )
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
