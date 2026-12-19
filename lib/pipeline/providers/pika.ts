import { BURST_VIDEO_POLL_INTERVAL_MS } from "../constants"
import {
  type DownloadedMedia,
  downloadOutput,
  parseDataUri,
  readErrorMessage,
  sleep,
} from "./http"
import { requireProviderApiKey } from "./provider-credentials"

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

  const deadline = Date.now() + timeoutMs
  let job = submitted
  try {
    while (job.status !== "completed") {
      if (job.status === "failed" || job.status === "cancelled") {
        throw new Error(job.error?.message || `Pika job ${job.status}.`)
      }
      if (Date.now() >= deadline) throw new Error("Timed out waiting for Pika API.")
      await sleep(options.pollIntervalMs ?? BURST_VIDEO_POLL_INTERVAL_MS, abortSignal)
      const poll = await fetch(`${PIKA_ORIGIN}/v1/media/jobs/${id}`, {
        headers: authHeaders(),
        signal: abortSignal,
      })
      if (!poll.ok) throw new Error(await readErrorMessage(poll, "Pika API"))
      job = (await poll.json()) as PikaJob
    }
  } catch (error) {
    if (abortSignal?.aborted) {
      await fetch(`${PIKA_ORIGIN}/v1/media/jobs/${id}/cancel`, {
        headers: authHeaders(),
        method: "POST",
      }).catch(() => undefined)
    }
    throw error
  }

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
