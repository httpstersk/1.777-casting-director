import type { ImageModelId, VideoModelId } from "../constants"
import type { MediaProviderAdapter, RunModelOptions } from "./adapter"
import {
  assertSafeProviderId,
  type DownloadedMedia,
  downloadOutput,
  extensionForMediaType,
  prepareUploadedInput,
  requestJson,
} from "./http"
import { pollJob } from "./job"
import { requireProviderApiKey } from "./provider-credentials"
import {
  fitPixelBudget,
  maybe,
  type ProviderAudioRequest,
  type ProviderImageRequest,
  type ProviderMeshRequest,
  type ProviderVideoRequest,
  readVideoOptions,
} from "./requests"

/** The only origin the Krea AI key is ever sent to. */
export const KREA_ORIGIN = "https://api.krea.ai"

/** Seedream 5.5 pixel ceiling on Krea (`2048 × 2048`). */
const KREA_SEEDREAM_MAX_PIXELS = 4_194_304
const KREA_SUNBURST_MAX_IMAGES = 10
const KREA_SEEDREAM_MAX_STYLE_IMAGES = 10
const KREA_HUNYUAN_PRO_MIN_FACES = 40_000

const ENDPOINT_ID = /^(?!.*\.\.)[\w.-]+\/[\w.-]+\/[\w.-]+(\/[\w.-]+)?$/
const JOB_ID = /^[\w-]+$/

type KreaUrlEntry =
  | string
  | { type?: string; url?: string }

interface KreaJob {
  error?: { code?: string; message?: string; param?: string } | null
  job_id?: string
  result?: {
    urls?: KreaUrlEntry[] | Record<string, string>
  } | null
  status?:
    | "backlogged"
    | "cancelled"
    | "completed"
    | "failed"
    | "finalizing"
    | "intermediate-complete"
    | "processing"
    | "queued"
    | "sampling"
    | "scheduled"
}

function authHeaders(): Record<string, string> {
  return {
    Accept: "application/json",
    Authorization: `Bearer ${requireProviderApiKey("krea")}`,
  }
}

/** Uploads bytes to Krea's asset store (`POST /assets`) and returns the hosted URL models can read. */
export async function uploadToKrea(options: {
  abortSignal?: AbortSignal
  bytes: Uint8Array
  contentType: string
  fileName?: string
}): Promise<string> {
  const { abortSignal, bytes, contentType } = options
  const form = new FormData()
  form.append(
    "file",
    new Blob([new Uint8Array(bytes)], { type: contentType }),
    options.fileName ?? `input.${extensionForMediaType(contentType)}`
  )
  const asset = await requestJson<{ image_url?: string }>(
    `${KREA_ORIGIN}/assets`,
    {
      body: form,
      headers: authHeaders(),
      method: "POST",
      providerLabel: "Krea AI",
      signal: abortSignal,
    }
  )
  const url = asset.image_url
  if (!url) throw new Error("Krea AI returned no asset URL.")
  if (new URL(url).protocol !== "https:") {
    throw new Error("Krea AI returned a non-HTTPS asset URL.")
  }
  return url
}

/** Krea caps media URI inputs at 1024 chars, so every data URI is uploaded; URLs pass through. */
export const prepareKreaInput = prepareUploadedInput(uploadToKrea)

/** Result of a finished Krea job. */
export interface KreaRun extends DownloadedMedia {
  endpointId: string
  /** Krea job id. For a 480p Kling 4.5 draft, this is the `draft_job_id` that completes it at 1080p. */
  jobId: string
  requestPayload: unknown
}

/** Options for {@link runKreaModel}. */
export interface RunKreaModelOptions {
  abortSignal?: AbortSignal
  /** Krea path after `/generate/`, e.g. `video/bytedance/seedance-2-6`. */
  endpointId: string
  input: Record<string, unknown>
  kind: RunModelOptions["kind"]
  pollIntervalMs?: number
  timeoutMs: number
}

function readOutputUrl(
  job: KreaJob,
  kind: RunKreaModelOptions["kind"]
): string | undefined {
  const urls = job.result?.urls
  if (!urls) return undefined

  if (Array.isArray(urls)) {
    if (kind === "3d") {
      const modelEntry = urls.find(
        (entry): entry is { type: string; url: string } =>
          typeof entry === "object" &&
          entry !== null &&
          entry.type === "model" &&
          typeof entry.url === "string"
      )
      if (modelEntry) return modelEntry.url
      const glbEntry = urls.find((entry) => {
        const candidate = typeof entry === "string" ? entry : entry?.url
        return typeof candidate === "string" && /\.glb(\?|$)/i.test(candidate)
      })
      if (glbEntry) {
        return typeof glbEntry === "string" ? glbEntry : glbEntry.url
      }
    }
    for (const entry of urls) {
      if (typeof entry === "string" && entry) return entry
      if (
        entry &&
        typeof entry === "object" &&
        typeof entry.url === "string" &&
        entry.url
      ) {
        return entry.url
      }
    }
    return undefined
  }

  if (typeof urls === "object") {
    if (kind === "3d" && typeof urls.model === "string" && urls.model) {
      return urls.model
    }
    return Object.values(urls).find(
      (value): value is string => typeof value === "string" && value.length > 0
    )
  }

  return undefined
}

/**
 * Submits a Krea generation job, polls `GET /jobs/{id}` until it settles,
 * cancels via `DELETE /jobs/{id}` on abort or timeout, and downloads the output.
 */
export async function runKreaModel(
  options: RunKreaModelOptions
): Promise<KreaRun> {
  const { abortSignal, endpointId, input, kind, timeoutMs } = options
  assertSafeProviderId(
    endpointId,
    ENDPOINT_ID,
    `Invalid Krea AI model "${endpointId}".`
  )

  const submitted = await requestJson<KreaJob>(
    `${KREA_ORIGIN}/generate/${endpointId}`,
    {
      body: JSON.stringify(input),
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      method: "POST",
      providerLabel: "Krea AI",
      signal: abortSignal,
    }
  )
  const id = assertSafeProviderId(
    submitted.job_id,
    JOB_ID,
    "Krea AI did not return a job id."
  )

  const job = await pollJob<KreaJob>({
    abortSignal,
    cancel: async () => {
      await fetch(`${KREA_ORIGIN}/jobs/${id}`, {
        headers: authHeaders(),
        method: "DELETE",
      }).catch(() => undefined)
    },
    fetchNext: () =>
      requestJson<KreaJob>(`${KREA_ORIGIN}/jobs/${id}`, {
        headers: authHeaders(),
        providerLabel: "Krea AI",
        signal: abortSignal,
      }),
    initial: submitted,
    label: "Krea AI",
    pollIntervalMs: options.pollIntervalMs,
    settle: (state) => {
      if (state.status === "failed" || state.status === "cancelled") {
        const detail =
          state.error?.message ||
          (state.error?.code
            ? `Krea AI job ${state.status} (${state.error.code}).`
            : `Krea AI job ${state.status}.`)
        throw new Error(detail)
      }
      return state.status === "completed"
    },
    timeoutMs,
  })

  const outputUrl = readOutputUrl(job, kind)
  if (!outputUrl) throw new Error("Krea AI returned no output.")
  const media = await downloadOutput(outputUrl, abortSignal)

  return {
    ...media,
    endpointId,
    jobId: id,
    requestPayload: { input, model: endpointId, provider: "krea" },
  }
}

type Input = Record<string, unknown>

function buildKreaImageInput(
  model: ImageModelId,
  request: ProviderImageRequest
): Input {
  const { aspectRatio, images, outputFormat, prompt, resolution } = request
  const pngOnly = outputFormat === "png" ? { output_format: "png" } : {}
  switch (model) {
    case "seedream": {
      const { height, width } = fitPixelBudget(
        request.width,
        request.height,
        KREA_SEEDREAM_MAX_PIXELS
      )
      const styleImages = images
        .slice(0, KREA_SEEDREAM_MAX_STYLE_IMAGES)
        .map((url) => ({ strength: 1, url }))
      return {
        height,
        prompt,
        ...(styleImages.length ? { style_images: styleImages } : {}),
        width,
      }
    }
    case "sunburst": {
      const cappedImages = images.slice(0, KREA_SUNBURST_MAX_IMAGES)
      return {
        aspect_ratio: aspectRatio,
        ...(cappedImages.length ? { image_urls: cappedImages } : {}),
        prompt,
        ...(request.quality ? { quality: request.quality } : {}),
        resolution,
        ...pngOnly,
      }
    }
    default:
      return {
        aspect_ratio: aspectRatio,
        ...(images.length ? { image_urls: [...images] } : {}),
        prompt,
        resolution,
        ...pngOnly,
      }
  }
}

function buildKreaVideoInput(
  model: VideoModelId,
  request: ProviderVideoRequest
): Input {
  const o = readVideoOptions(request)
  switch (model) {
    case "seedance-2.6":
    case "happy-wan":
      return {
        prompt: request.prompt,
        ...maybe("aspect_ratio", o.aspectRatio),
        ...maybe("duration", o.duration),
        resolution: o.resolution,
        ...maybe("generate_audio", o.audioToggle),
        ...(o.images.length ? { reference_images: o.images } : {}),
        ...(o.videos.length ? { reference_videos: o.videos } : {}),
        ...(o.audios.length ? { reference_audios: o.audios } : {}),
      }
    case "muse-video-2":
      return {
        prompt: request.prompt,
        ...maybe("aspect_ratio", o.aspectRatio),
        ...maybe("duration", o.duration),
        ...(o.images.length ? { reference_images: o.images } : {}),
        ...(o.videos.length ? { reference_videos: o.videos } : {}),
        ...(o.audios.length ? { reference_audios: o.audios } : {}),
      }
    default:
      return {
        prompt: request.prompt,
        ...maybe("start_image", o.startImage ?? o.images[0]),
        ...maybe("aspect_ratio", o.aspectRatio),
        ...maybe("duration", o.duration),
        resolution: o.resolution,
      }
  }
}

function buildKreaAudioInput(request: ProviderAudioRequest): Input {
  return { prompt: request.prompt }
}

function buildKreaMeshInput(request: ProviderMeshRequest): Input {
  return {
    enable_pbr: request.enablePbr,
    face_count: Math.max(KREA_HUNYUAN_PRO_MIN_FACES, request.faceCount),
    generate_texture: true,
    image_urls: [request.inputImage],
    input_mode: "image",
  }
}

export const kreaAdapter: MediaProviderAdapter = {
  buildAudioInput: buildKreaAudioInput,
  buildDraftCompletionInput: (draftId) => ({ draft_job_id: draftId }),
  buildImageInput: buildKreaImageInput,
  buildMeshInput: buildKreaMeshInput,
  buildVideoInput: buildKreaVideoInput,
  prepareInput: prepareKreaInput,
  async run(options) {
    const run = await runKreaModel(options)
    return {
      bytes: run.bytes,
      draftId: run.jobId,
      endpointId: run.endpointId,
      jobId: run.jobId,
      mediaType: run.mediaType,
      requestPayload: run.requestPayload,
    }
  },
  upload: uploadToKrea,
}
