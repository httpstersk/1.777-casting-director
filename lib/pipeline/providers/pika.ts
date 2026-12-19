import type { ImageModelId, VideoModelId } from "../constants"
import type { MediaProviderAdapter } from "./adapter"
import {
  type DownloadedMedia,
  downloadOutput,
  parseDataUri,
  readErrorMessage,
} from "./http"
import { pollJob } from "./job"
import { requireProviderApiKey } from "./provider-credentials"
import {
  maybe,
  type ProviderImageRequest,
  type ProviderVideoRequest,
  readVideoOptions,
  seedreamSize,
} from "./requests"

/** The only origin the Pika API key is ever sent to. */
export const PIKA_ORIGIN = "https://api.dev.pika.art"

const API_ID = /^[\w.-]+\/[\w.-]+(\/[\w.-]+)?$/

interface PikaJob {
  error?: { code?: string; message?: string } | null
  id?: string
  output?: {
    audio?: { url?: string | null }
    images?: { url?: string | null }[]
    video?: { url?: string | null }
  } | null
  status?: "cancelled" | "completed" | "failed" | "queued" | "running"
}

function authHeaders(): Record<string, string> {
  return { "X-API-Key": requireProviderApiKey("pika") }
}

/** Uploads bytes to Pika's presigned storage and returns the hosted URL models can read. */
export async function uploadToPika(options: {
  abortSignal?: AbortSignal
  bytes: Uint8Array
  contentType: string
}): Promise<string> {
  const { abortSignal, bytes, contentType } = options
  const init = await fetch(`${PIKA_ORIGIN}/v1/media/uploads`, {
    body: JSON.stringify({ content_type: contentType, size_bytes: bytes.byteLength }),
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    method: "POST",
    signal: abortSignal,
  })
  if (!init.ok) throw new Error(await readErrorMessage(init, "Pika API"))

  const ticket = (await init.json()) as {
    headers?: Record<string, string>
    method?: string
    upload_url?: string
    url?: string
  }
  if (!ticket.url) throw new Error("Pika API returned no upload URL.")
  if (!ticket.upload_url) return ticket.url // Legacy response: already hosted.
  if (new URL(ticket.upload_url).protocol !== "https:") {
    throw new Error("Pika API returned a non-HTTPS upload URL.")
  }

  const put = await fetch(ticket.upload_url, {
    body: new Uint8Array(bytes),
    headers: { "Content-Type": contentType, ...(ticket.headers ?? {}) },
    method: ticket.method ?? "PUT",
    signal: abortSignal,
  })
  if (!put.ok) {
    throw new Error(`Failed to upload media to Pika storage (${put.status}).`)
  }
  return ticket.url
}

/** Pika models read hosted URLs only, so data URIs are uploaded; URLs pass through. */
export async function preparePikaInput(
  value: string,
  abortSignal?: AbortSignal
): Promise<string> {
  const parsed = parseDataUri(value)
  if (!parsed) return value
  return uploadToPika({
    abortSignal,
    bytes: parsed.bytes,
    contentType: parsed.mediaType,
  })
}

/** Result of a finished Pika job. */
export interface PikaRun extends DownloadedMedia {
  endpointId: string
  /** Pika job id. For a Kling draft this is the `draft_job_id` that completes it. */
  jobId: string
  requestPayload: unknown
}

/** Options for {@link runPikaModel}. */
export interface RunPikaModelOptions {
  abortSignal?: AbortSignal
  /** Pika `api_id`, e.g. `bytedance/seedance-2.6/reference-to-video`. */
  endpointId: string
  input: Record<string, unknown>
  kind: "audio" | "image" | "video"
  pollIntervalMs?: number
  timeoutMs: number
}

function readOutputUrl(job: PikaJob, kind: RunPikaModelOptions["kind"]) {
  if (kind === "video") return job.output?.video?.url
  if (kind === "audio") return job.output?.audio?.url
  return job.output?.images?.[0]?.url
}

/** Submits a Pika job, polls it to a terminal state, cancels on abort, and downloads the output. */
export async function runPikaModel(options: RunPikaModelOptions): Promise<PikaRun> {
  const { abortSignal, endpointId, input, kind, timeoutMs } = options
  if (!API_ID.test(endpointId)) {
    throw new Error(`Invalid Pika API model "${endpointId}".`)
  }

  const submit = await fetch(`${PIKA_ORIGIN}/v1/media/${endpointId}`, {
    body: JSON.stringify(input),
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    method: "POST",
    signal: abortSignal,
  })
  if (!submit.ok) throw new Error(await readErrorMessage(submit, "Pika API"))

  const submitted = (await submit.json()) as PikaJob
  const id = submitted.id
  if (!id || !/^[\w-]+$/.test(id)) {
    throw new Error("Pika API did not return a job id.")
  }

  const job = await pollJob<PikaJob>({
    abortSignal,
    cancel: async () => {
      await fetch(`${PIKA_ORIGIN}/v1/media/jobs/${id}/cancel`, {
        headers: authHeaders(),
        method: "POST",
      }).catch(() => undefined)
    },
    fetchNext: async () => {
      const poll = await fetch(`${PIKA_ORIGIN}/v1/media/jobs/${id}`, {
        headers: authHeaders(),
        signal: abortSignal,
      })
      if (!poll.ok) throw new Error(await readErrorMessage(poll, "Pika API"))
      return (await poll.json()) as PikaJob
    },
    initial: submitted,
    label: "Pika API",
    pollIntervalMs: options.pollIntervalMs,
    settle: (state) => {
      if (state.status === "failed" || state.status === "cancelled") {
        throw new Error(state.error?.message || `Pika job ${state.status}.`)
      }
      return state.status === "completed"
    },
    timeoutMs,
  })

  const outputUrl = readOutputUrl(job, kind)
  if (!outputUrl) throw new Error("Pika API returned no output.")
  const media = await downloadOutput(outputUrl, abortSignal)

  return {
    ...media,
    endpointId,
    jobId: id,
    requestPayload: { input, model: endpointId, provider: "pika" },
  }
}

type Input = Record<string, unknown>

function buildPikaImageInput(
  model: ImageModelId,
  request: ProviderImageRequest
): Input {
  const { aspectRatio, images, outputFormat, prompt, resolution } = request
  const format = outputFormat ? { output_format: outputFormat } : {}
  switch (model) {
    case "seedream":
      return {
        aspect_ratio: aspectRatio,
        image_urls: images,
        prompt,
        size: seedreamSize(request.width, request.height),
        ...format,
      }
    case "sunburst":
      return {
        aspect_ratio: aspectRatio,
        image_urls: images,
        prompt,
        resolution,
        ...(request.quality ? { quality: request.quality } : {}),
      }
    default:
      return {
        aspect_ratio: aspectRatio,
        image_urls: images,
        prompt,
        resolution,
        ...format,
      }
  }
}

function buildPikaVideoInput(
  model: VideoModelId,
  request: ProviderVideoRequest
): Input {
  const o = readVideoOptions(request)
  switch (model) {
    case "seedance-2.6":
      return {
        prompt: request.prompt,
        ...maybe("duration", o.duration),
        resolution: o.resolution,
        ...maybe("generate_audio", o.audioToggle),
        ...maybe("ratio", o.aspectRatio),
        ...(o.images.length ? { image_urls: o.images } : {}),
        ...(o.videos.length ? { video_urls: o.videos } : {}),
        ...(o.audios.length ? { audio_urls: o.audios } : {}),
      }
    case "happy-wan":
      return {
        prompt: request.prompt,
        resolution:
          typeof o.resolution === "string"
            ? o.resolution.replace(/p$/, "")
            : o.resolution,
        ...maybe("audio", o.audioToggle),
        ...maybe("ratio", o.aspectRatio),
        ...maybe("duration", o.duration),
        ...(o.images.length ? { reference_image_urls: o.images } : {}),
        ...(o.videos.length ? { reference_video_urls: o.videos } : {}),
        ...(o.audios.length ? { reference_audio_urls: o.audios } : {}),
      }
    case "muse-video-2":
      return {
        prompt: request.prompt,
        ...maybe("duration", o.duration),
        ...maybe("aspect_ratio", o.aspectRatio),
        resolution: o.resolution,
        ...(o.images.length ? { image_urls: o.images } : {}),
        ...(o.audios.length ? { audio_urls: o.audios } : {}),
      }
    default:
      return {
        prompt: request.prompt,
        ...maybe("image_url", o.startImage ?? o.images[0]),
        ...maybe("duration", o.duration),
        resolution: o.resolution,
      }
  }
}

export const pikaAdapter: MediaProviderAdapter = {
  buildDraftCompletionInput: (draftId) => ({ draft_job_id: draftId }),
  buildImageInput: buildPikaImageInput,
  buildVideoInput: buildPikaVideoInput,
  prepareInput: preparePikaInput,
  async run(options) {
    const run = await runPikaModel(options)
    return {
      bytes: run.bytes,
      draftId: run.jobId,
      endpointId: run.endpointId,
      jobId: run.jobId,
      mediaType: run.mediaType,
      requestPayload: run.requestPayload,
    }
  },
  upload: uploadToPika,
}
