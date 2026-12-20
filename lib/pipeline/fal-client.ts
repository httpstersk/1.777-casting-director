import { createFal, type FalProvider } from "@ai-sdk/fal"
import { createDownload } from "ai"

import {
  MAX_PERSISTED_MEDIA_BYTES,
  MAX_UPLOAD_BYTES,
  MAX_VIDEO_DOWNLOAD_BYTES,
} from "./constants"
import { FalApiKeyMissingError, resolveFalApiKey } from "./fal-credentials"
import { assertAllowedRemoteMediaUrl } from "./media-security"
import { pollJob } from "./providers/job"
import { VIDEO_MODEL_PARTNER_QUEUE_PREFIXES } from "./video-models"

const FAL_QUEUE_ORIGIN = "https://queue.fal.run"
const FAL_QUEUE_ORIGIN_PREFIX = `${FAL_QUEUE_ORIGIN}/`
const FAL_QUEUE_FAL_AI_PREFIX = `${FAL_QUEUE_ORIGIN}/fal-ai/`

/**
 * Shared size-capped downloader (`MAX_VIDEO_DOWNLOAD_BYTES`) for retrieving
 * rendered MP4 clips from fal.ai result URLs.
 */
export const downloadFalVideo = createDownload({
  maxBytes: MAX_VIDEO_DOWNLOAD_BYTES,
})

/** Shared size-capped downloader (`MAX_UPLOAD_BYTES`) for retrieving audio from fal.ai result URLs. */
export const downloadFalUpload = createDownload({
  maxBytes: MAX_UPLOAD_BYTES,
})

/** Shared size-capped downloader (`MAX_PERSISTED_MEDIA_BYTES`) for retrieving generated assets (e.g. GLBs). */
export const downloadFalMedia = createDownload({
  maxBytes: MAX_PERSISTED_MEDIA_BYTES,
})

/** Rejects any queue URL outside `https://queue.fal.run` so the API key never leaves fal's queue host. */
export function assertFalQueueUrl(
  url: string | undefined,
  label: string
): string {
  if (!url || new URL(url).origin !== FAL_QUEUE_ORIGIN) {
    throw new Error(`fal.ai returned an unexpected ${label}.`)
  }
  return url
}

interface FalQueueSubmitPayload {
  response_url?: string
  status_url?: string
}

interface FalQueueStatusPayload {
  error?: string
  status?: string
}

/** Options for {@link runFalQueueJob}. */
export interface RunFalQueueJobOptions {
  abortSignal?: AbortSignal
  endpoint: string
  failureMessage: string
  label: string
  payload: unknown
  pollIntervalMs: number
  timeoutMs: number
}

/**
 * Submits a job directly to `https://queue.fal.run/<endpoint>`, polls its
 * `status_url` via {@link pollJob}, and returns the parsed JSON result from
 * `response_url`. Rejects any queue URL outside `queue.fal.run` so the API key
 * is never sent to another host.
 */
export async function runFalQueueJob<TResult>(
  options: RunFalQueueJobOptions
): Promise<TResult> {
  const {
    abortSignal,
    endpoint,
    failureMessage,
    label,
    payload,
    pollIntervalMs,
    timeoutMs,
  } = options
  const authorization = { Authorization: `Key ${getFalApiKey()}` }

  const submitResponse = await fetch(`${FAL_QUEUE_ORIGIN}/${endpoint}`, {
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

  async function fetchStatus(): Promise<FalQueueStatusPayload> {
    const response = await fetch(statusUrl, {
      headers: authorization,
      signal: abortSignal,
    })
    if (!response.ok) {
      throw new Error(await readFalQueueErrorMessage(response))
    }
    return (await response.json()) as FalQueueStatusPayload
  }

  await pollJob<FalQueueStatusPayload>({
    abortSignal,
    cancel: async () => {},
    fetchNext: fetchStatus,
    initial: await fetchStatus(),
    label,
    pollIntervalMs,
    settle: (status) => {
      if (status.status === "COMPLETED") {
        if (status.error) throw new Error(status.error)
        return true
      }
      if (status.status === "FAILED" || status.status === "CANCELLED") {
        throw new Error(status.error?.trim() || failureMessage)
      }
      return false
    },
    timeoutMs,
  })

  const resultResponse = await fetch(responseUrl, {
    headers: authorization,
    signal: abortSignal,
  })
  if (!resultResponse.ok) {
    throw new Error(await readFalQueueErrorMessage(resultResponse))
  }
  return (await resultResponse.json()) as TResult
}

/** Checks `url` against the remote media allowlist and downloads its bytes with `downloader`. */
export async function downloadAllowedFalBytes(options: {
  abortSignal?: AbortSignal
  downloader: typeof downloadFalUpload
  url: string
}): Promise<Uint8Array> {
  assertAllowedRemoteMediaUrl(options.url)
  const { data } = await options.downloader({
    abortSignal: options.abortSignal,
    url: new URL(options.url),
  })
  return data
}

interface FalValidationDetailItem {
  loc?: readonly (number | string)[]
  msg?: string
}

interface FalQueueErrorPayload {
  detail?: string | readonly FalValidationDetailItem[]
  error?: {
    code?: number
    message?: string
  }
  message?: string
}

/**
 * Extracts a human-readable error message from a fal.ai queue error JSON payload.
 */
function formatFalQueueErrorMessage(
  payload: FalQueueErrorPayload | null,
  rawText: string,
  status: number,
  statusText: string
): string {
  if (typeof payload?.error?.message === "string" && payload.error.message) {
    return payload.error.message
  }

  if (typeof payload?.detail === "string" && payload.detail) {
    return payload.detail
  }

  if (Array.isArray(payload?.detail) && payload.detail.length > 0) {
    return payload.detail
      .map((item) => {
        const path = Array.isArray(item.loc) ? item.loc.join(".") : "input"
        return `${path}: ${item.msg ?? "Invalid value"}`
      })
      .join("; ")
  }

  if (typeof payload?.message === "string" && payload.message) {
    return payload.message
  }

  return (
    rawText.trim() || statusText || `fal.ai queue request failed (${status})`
  )
}

/**
 * Rewrites a misrouted `queue.fal.run/fal-ai/<partner>/...` URL to the
 * partner endpoint's actual mount point at `queue.fal.run/<partner>/...`.
 *
 * `@ai-sdk/fal`'s `FalVideoModel` unconditionally prefixes queue submission
 * URLs with `/fal-ai/`. Partner endpoints such as
 * `bytedance/seedance-2.6/reference-to-video`,
 * `alibaba/happy-wan/reference-to-video`,
 * `meta/muse-video-2/reference-to-video`, and
 * `kling/v4.5-preview/image-to-video` are mounted directly at
 * `https://queue.fal.run/<partner>/...`. Sending a POST to
 * `/fal-ai/<partner>/...` enqueues the job on a legacy or nonexistent app.
 *
 * @param rawUrl - Request URL as dispatched by `@ai-sdk/fal`.
 * @returns The corrected URL, or `rawUrl` unchanged when no rewrite applies.
 */
export function rewriteFalQueueUrl(rawUrl: string): string {
  if (!rawUrl.startsWith(FAL_QUEUE_FAL_AI_PREFIX)) {
    return rawUrl
  }
  const rest = rawUrl.slice(FAL_QUEUE_FAL_AI_PREFIX.length)
  const isPartnerRoute = VIDEO_MODEL_PARTNER_QUEUE_PREFIXES.some((prefix) =>
    rest.startsWith(prefix)
  )
  return isPartnerRoute ? `${FAL_QUEUE_ORIGIN_PREFIX}${rest}` : rawUrl
}

/**
 * Rebuilds a `fetch` input (string, `URL`, or `Request`) with `resolvedUrl`,
 * preserving the original input's type and any `Request` options.
 *
 * @param input - Original `fetch` input.
 * @param resolvedUrl - URL to substitute, from {@link rewriteFalQueueUrl}.
 * @returns A `fetch` input pointing at `resolvedUrl`.
 */
function withResolvedUrl(
  input: Parameters<typeof fetch>[0],
  resolvedUrl: string
): Parameters<typeof fetch>[0] {
  if (typeof input === "string") return resolvedUrl
  if (input instanceof URL) return new URL(resolvedUrl)
  return new Request(resolvedUrl, input)
}

/**
 * Parses a raw `queue.fal.run` error body as JSON, returning `null` when the
 * upstream payload is non-JSON or not an object.
 */
function parseFalQueueErrorPayload(
  rawText: string
): FalQueueErrorPayload | null {
  try {
    const parsed: unknown = JSON.parse(rawText)
    return parsed && typeof parsed === "object"
      ? (parsed as FalQueueErrorPayload)
      : null
  } catch {
    return null
  }
}

/**
 * Normalizes a non-OK `queue.fal.run` response into the
 * `{ error: { message, code } }` shape `@ai-sdk/fal`'s `FalVideoModel` expects.
 *
 * `queue.fal.run` returns FastAPI `{ detail: ... }` error payloads, while
 * `FalVideoModel` only recognizes `{ error: { message, code } }`. The polling
 * sentinel `"Request is still in progress"` and already-normalized payloads
 * pass through unchanged.
 *
 * @param response - Non-OK response received from `queue.fal.run`.
 * @returns The original response, or a rebuilt response with a normalized body.
 */
async function normalizeFalQueueErrorResponse(
  response: Response
): Promise<Response> {
  const rawText = await response.clone().text()
  const parsed = parseFalQueueErrorPayload(rawText)

  if (parsed?.detail === "Request is still in progress") {
    return response
  }

  if (
    typeof parsed?.error?.message === "string" &&
    typeof parsed?.error?.code === "number"
  ) {
    return response
  }

  const message = formatFalQueueErrorMessage(
    parsed,
    rawText,
    response.status,
    response.statusText
  )

  const normalizedHeaders = new Headers(response.headers)
  normalizedHeaders.set("content-type", "application/json")

  return new Response(
    JSON.stringify({
      ...parsed,
      error: {
        code: response.status,
        message,
      },
    }),
    {
      headers: normalizedHeaders,
      status: response.status,
      statusText: response.statusText || message,
    }
  )
}

/** Returns the URL string of any `fetch` input (string, `URL`, or `Request`). */
function getRequestUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === "string") return input
  if (input instanceof URL) return input.toString()
  return input.url
}

/**
 * Custom fetch wrapper for `@ai-sdk/fal` that rewrites misrouted queue URLs
 * ({@link rewriteFalQueueUrl}) and normalizes FastAPI error payloads
 * ({@link normalizeFalQueueErrorResponse}) on `queue.fal.run`.
 */
const falQueueAwareFetch: typeof fetch = async (input, init) => {
  const rawUrl = getRequestUrl(input)
  const resolvedUrl = rewriteFalQueueUrl(rawUrl)
  const resolvedInput =
    resolvedUrl === rawUrl ? input : withResolvedUrl(input, resolvedUrl)

  const response = await fetch(resolvedInput, init)

  if (response.ok || !resolvedUrl.startsWith(FAL_QUEUE_ORIGIN_PREFIX)) {
    return response
  }

  return normalizeFalQueueErrorResponse(response)
}

/** Provider instance plus what it observed, from {@link createRecordingFalClient}. */
export interface RecordingFalClient {
  /** `@ai-sdk/fal` provider whose requests and responses are recorded. */
  client: FalProvider
  /** The `draft_id` seen in a completed queue result, or `undefined` when none arrived. */
  getDraftId: () => string | undefined
  /** The parsed JSON body of the generation request sent to fal, or `undefined` before it is sent. */
  getRequestPayload: () => unknown
}

/**
 * Creates a one-shot `@ai-sdk/fal` provider that records the JSON payload it
 * submits to fal and the `draft_id` fal returns for a draft-mode render.
 *
 * The payload is the body of the first `POST` (the generation request); later
 * requests are queue status and result polls.
 *
 * `FalVideoModel` validates results against a fixed schema that discards
 * `draft_id`, so the id never reaches `experimental_generateVideo`'s result.
 * Without it the draft cannot be completed at 1080p, so it is read here from a
 * cloned copy of the queue result response before the SDK parses it.
 *
 * Use one instance per generation attempt so what it records always pairs with
 * the endpoint that produced it.
 */
export function createRecordingFalClient(): RecordingFalClient {
  // Each provider instance records observations from its own request lifecycle.
  const observed: { draftId?: string; requestPayload?: unknown } = {}

  const capturingFetch: typeof fetch = async (input, init) => {
    const method =
      init?.method ?? (input instanceof Request ? input.method : "GET")
    if (
      observed.requestPayload === undefined &&
      method.toUpperCase() === "POST" &&
      typeof init?.body === "string"
    ) {
      try {
        observed.requestPayload = JSON.parse(init.body)
      } catch {
        // Not a JSON request body; nothing to record.
      }
    }

    const response = await falQueueAwareFetch(input, init)

    if (
      observed.draftId === undefined &&
      response.ok &&
      rewriteFalQueueUrl(getRequestUrl(input)).startsWith(
        FAL_QUEUE_ORIGIN_PREFIX
      )
    ) {
      try {
        const body = (await response.clone().json()) as { draft_id?: unknown }
        if (typeof body.draft_id === "string" && body.draft_id) {
          observed.draftId = body.draft_id
        }
      } catch {
        // Submit and status responses are not result payloads; nothing to capture.
      }
    }

    return response
  }

  return {
    client: createFal({
      apiKey: () => getFalApiKey(),
      fetch: capturingFetch,
    }),
    getDraftId: () => observed.draftId,
    getRequestPayload: () => observed.requestPayload,
  }
}

/**
 * Resolves the active fal.ai API key (UI-saved local override first, then
 * `FAL_API_KEY`, then `FAL_KEY`).
 *
 * @throws {@link FalApiKeyMissingError} When no fal.ai API key is configured.
 */
export function getFalApiKey(): string {
  const apiKey = resolveFalApiKey()
  if (!apiKey) {
    throw new FalApiKeyMissingError()
  }
  return apiKey
}

/**
 * Reads a human-readable message from a non-OK `queue.fal.run` response,
 * handling FastAPI `detail` payloads, `{ error: { message } }`, and plain text.
 */
export async function readFalQueueErrorMessage(
  response: Response
): Promise<string> {
  const rawText = await response.text()
  const parsed = parseFalQueueErrorPayload(rawText)
  return formatFalQueueErrorMessage(
    parsed,
    rawText,
    response.status,
    response.statusText
  )
}
