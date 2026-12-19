import type { ImageModelId, VideoModelId } from "../constants"
import type { MediaProviderAdapter } from "./adapter"
import {
  type DownloadedMedia,
  downloadOutput,
  extensionForMediaType,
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

/** The only origin the Sunra key is ever sent to. */
export const SUNRA_ORIGIN = "https://api.sunra.ai"

const ENDPOINT_ID = /^[\w.-]+\/[\w.-]+(\/[\w.-]+)?$/
const REQUEST_ID = /^[\w-]+$/

interface SunraStatus {
  error?: { code?: string; message?: string; retryable?: boolean } | null
  status?: "CANCELED" | "COMPLETED" | "IN_PROGRESS" | "IN_QUEUE"
  success?: boolean
}

interface SunraResult {
  audio?: { url?: string | null }
  draft_task_id?: string
  images?: { url?: string | null }[]
  video?: { url?: string | null }
}

function authHeaders(): Record<string, string> {
  return { Authorization: `Key ${requireProviderApiKey("sunra")}` }
}

/** Uploads bytes through Sunra's presigned storage and returns the hosted URL models can read. */
export async function uploadToSunra(options: {
  abortSignal?: AbortSignal
  bytes: Uint8Array
  contentType: string
  fileName?: string
}): Promise<string> {
  const { abortSignal, bytes, contentType } = options
  const init = await fetch(`${SUNRA_ORIGIN}/v1/storage/upload/initiate`, {
    body: JSON.stringify({
      content_type: contentType,
      file_name: options.fileName ?? `input.${extensionForMediaType(contentType)}`,
    }),
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    method: "POST",
    signal: abortSignal,
  })
  if (!init.ok) throw new Error(await readErrorMessage(init, "Sunra"))

  const ticket = (await init.json()) as { file_url?: string; upload_url?: string }
  if (!ticket.upload_url || !ticket.file_url) {
    throw new Error("Sunra returned no upload URL.")
  }
  if (new URL(ticket.upload_url).protocol !== "https:") {
    throw new Error("Sunra returned a non-HTTPS upload URL.")
  }

  // The presigned URL carries its own authorization, so the API key stays out of this request.
  const put = await fetch(ticket.upload_url, {
    body: new Uint8Array(bytes),
    headers: { "Content-Type": contentType },
    method: "PUT",
    signal: abortSignal,
  })
  if (!put.ok) throw new Error(`Failed to upload media to Sunra storage (${put.status}).`)
  return ticket.file_url
}

/**
 * Sunra caps queue bodies at 100 KiB, so every data URI is uploaded; URLs pass through.
 */
export async function prepareSunraInput(
  value: string,
  abortSignal?: AbortSignal
): Promise<string> {
  const parsed = parseDataUri(value)
  if (!parsed) return value
  return uploadToSunra({ abortSignal, bytes: parsed.bytes, contentType: parsed.mediaType })
}

/** Result of a finished Sunra request. */
export interface SunraRun extends DownloadedMedia {
  /** Id that completes a Kling draft, when the result carries one. */
  draftId?: string
  endpointId: string
  requestId: string
  requestPayload: unknown
}

/** Options for {@link runSunraModel}. */
export interface RunSunraModelOptions {
  abortSignal?: AbortSignal
  /** Sunra model path, e.g. `bytedance/seedance-2.6/reference-to-video`. */
  endpointId: string
  input: Record<string, unknown>
  kind: "audio" | "image" | "video"
  pollIntervalMs?: number
  timeoutMs: number
}

function readOutputUrl(result: SunraResult, kind: RunSunraModelOptions["kind"]) {
  if (kind === "video") return result.video?.url
  if (kind === "audio") return result.audio?.url
  return result.images?.[0]?.url
}

/**
 * Submits a Sunra queue request, polls it to completion, cancels it on abort,
 * and downloads the output. Every follow-up URL is built from the validated
 * request id, never taken from a response body.
 */
export async function runSunraModel(options: RunSunraModelOptions): Promise<SunraRun> {
  const { abortSignal, endpointId, input, kind, timeoutMs } = options
  if (!ENDPOINT_ID.test(endpointId)) {
    throw new Error(`Invalid Sunra model "${endpointId}".`)
  }

  const submit = await fetch(`${SUNRA_ORIGIN}/v1/queue/${endpointId}`, {
    body: JSON.stringify(input),
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    method: "POST",
    signal: abortSignal,
  })
  if (!submit.ok) throw new Error(await readErrorMessage(submit, "Sunra"))

  const { request_id: id } = (await submit.json()) as { request_id?: string }
  if (!id || !REQUEST_ID.test(id)) {
    throw new Error("Sunra did not return a request id.")
  }
  const requestUrl = `${SUNRA_ORIGIN}/v1/queue/requests/${id}`

  await pollJob<SunraStatus>({
    abortSignal,
    cancel: async () => {
      await fetch(`${requestUrl}/cancel`, { headers: authHeaders(), method: "PUT" }).catch(
        () => undefined
      )
    },
    fetchNext: async () => {
      const poll = await fetch(`${requestUrl}/status`, {
        headers: authHeaders(),
        signal: abortSignal,
      })
      if (!poll.ok) throw new Error(await readErrorMessage(poll, "Sunra"))
      return (await poll.json()) as SunraStatus
    },
    initial: { status: "IN_QUEUE" },
    label: "Sunra",
    pollIntervalMs: options.pollIntervalMs,
    settle: (state) => {
      if (state.status === "CANCELED" || state.success === false) {
        throw new Error(state.error?.message || `Sunra request ${state.status === "CANCELED" ? "canceled" : "failed"}.`)
      }
      return state.status === "COMPLETED"
    },
    timeoutMs,
  })

  const resultResponse = await fetch(requestUrl, {
    headers: authHeaders(),
    signal: abortSignal,
  })
  if (!resultResponse.ok) throw new Error(await readErrorMessage(resultResponse, "Sunra"))
  const result = (await resultResponse.json()) as SunraResult

  const outputUrl = readOutputUrl(result, kind)
  if (!outputUrl) throw new Error("Sunra returned no output.")
  const media = await downloadOutput(outputUrl, abortSignal)

  return {
    ...media,
    draftId: result.draft_task_id,
    endpointId,
    requestId: id,
    requestPayload: { input, model: endpointId, provider: "sunra" },
  }
}

type Input = Record<string, unknown>

function buildSunraImageInput(model: ImageModelId, request: ProviderImageRequest): Input {
  const { aspectRatio, images, outputFormat, prompt, resolution } = request
  const format = outputFormat ? { output_format: outputFormat } : {}
  switch (model) {
    case "seedream":
      return {
        aspect_ratio: aspectRatio,
        images,
        prompt,
        resolution: seedreamSize(request.width, request.height),
        ...format,
      }
    case "sunburst":
      return {
        height: request.height,
        images,
        prompt,
        width: request.width,
        ...(request.quality ? { quality: request.quality } : {}),
      }
    default:
      return { aspect_ratio: aspectRatio, images, prompt, resolution, ...format }
  }
}

function buildSunraVideoInput(model: VideoModelId, request: ProviderVideoRequest): Input {
  const o = readVideoOptions(request)
  const common = { prompt: request.prompt, ...maybe("duration", o.duration), resolution: o.resolution }
  switch (model) {
    case "seedance-2.6":
      return {
        ...common,
        ...maybe("generate_audio", o.audioToggle),
        ...maybe("ratio", o.aspectRatio),
        ...(o.images.length ? { reference_images: o.images } : {}),
        ...(o.videos.length ? { reference_videos: o.videos } : {}),
        ...(o.audios.length ? { reference_audios: o.audios } : {}),
      }
    case "happy-wan":
      return {
        ...common,
        ...maybe("audio", o.audioToggle),
        ...maybe("ratio", o.aspectRatio),
        ...(o.images.length ? { reference_image_urls: o.images } : {}),
        ...(o.videos.length ? { reference_video_urls: o.videos } : {}),
        ...(o.audios.length ? { reference_audio_urls: o.audios } : {}),
      }
    case "muse-video-2":
      return {
        ...common,
        ...maybe("aspect_ratio", o.aspectRatio),
        ...(o.images.length ? { reference_image_urls: o.images } : {}),
        ...(o.audios.length ? { reference_audio_urls: o.audios } : {}),
      }
    default:
      return {
        ...common,
        ...maybe("image_url", o.startImage ?? o.images[0]),
        ...(o.resolution === "480p" ? { draft: true } : {}),
      }
  }
}

export const sunraAdapter: MediaProviderAdapter = {
  buildDraftCompletionInput: (draftId) => ({ draft_task_id: draftId }),
  buildImageInput: buildSunraImageInput,
  buildVideoInput: buildSunraVideoInput,
  prepareInput: prepareSunraInput,
  async run(options) {
    const run = await runSunraModel(options)
    return {
      bytes: run.bytes,
      draftId: run.draftId,
      endpointId: run.endpointId,
      jobId: run.requestId,
      mediaType: run.mediaType,
      requestPayload: run.requestPayload,
    }
  },
  upload: uploadToSunra,
}
