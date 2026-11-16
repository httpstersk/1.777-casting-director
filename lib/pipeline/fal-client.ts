import { createFal, type FalProvider } from "@ai-sdk/fal"
import { createDownload } from "ai"

import { MAX_VIDEO_DOWNLOAD_BYTES } from "./constants"

const FAL_QUEUE_BYTEDANCE_WRONG_PREFIX =
  "https://queue.fal.run/fal-ai/bytedance/"
const FAL_QUEUE_BYTEDANCE_ROOT_PREFIX = "https://queue.fal.run/bytedance/"
const FAL_QUEUE_ORIGIN_PREFIX = "https://queue.fal.run/"

/**
 * Shared size-capped downloader (`MAX_VIDEO_DOWNLOAD_BYTES`) for retrieving
 * rendered MP4 clips from fal.ai result URLs.
 */
export const downloadFalVideo = createDownload({
  maxBytes: MAX_VIDEO_DOWNLOAD_BYTES,
})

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
 * Rewrites a misrouted `queue.fal.run/fal-ai/bytedance/...` URL to the
 * partner endpoint's actual mount point at `queue.fal.run/bytedance/...`.
 *
 * `@ai-sdk/fal`'s `FalVideoModel` unconditionally prefixes queue submission
 * URLs with `/fal-ai/`. Partner endpoints such as
 * `bytedance/seedance-2.5/us/reference-to-video` are mounted directly at
 * `https://queue.fal.run/bytedance/...`. Sending a POST to
 * `/fal-ai/bytedance/seedance-2.5/...` enqueues the job on the legacy
 * `fal-ai/bytedance` app (returning HTTP 200), which later fails in the
 * worker with `"Path /seedance-2.5/... not found"`.
 *
 * @param rawUrl - Request URL as dispatched by `@ai-sdk/fal`.
 * @returns The corrected URL, or `rawUrl` unchanged when no rewrite applies.
 */
function rewriteFalQueueUrl(rawUrl: string): string {
  if (!rawUrl.startsWith(FAL_QUEUE_BYTEDANCE_WRONG_PREFIX)) {
    return rawUrl
  }
  return rawUrl.replace(
    FAL_QUEUE_BYTEDANCE_WRONG_PREFIX,
    FAL_QUEUE_BYTEDANCE_ROOT_PREFIX
  )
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

/**
 * Drops a JSON `seed: null` before `@ai-sdk/fal` parses an image result.
 *
 * MiniMax H3 Image (and the image schema in `@ai-sdk/fal`) disagree on seed:
 * the model sends `null` when it has no seed, and the schema types `seed` as
 * `z.number().optional()`, which rejects `null`. The render has already
 * succeeded; the thrown message is the generic "Invalid JSON response".
 * Removing the key lets the rest of the payload through. Video results allow
 * a null seed, so dropping it there is a no-op for the video parser.
 */
async function omitNullFalImageSeed(response: Response): Promise<Response> {
  if (!response.ok) return response
  const contentType = response.headers.get("content-type") ?? ""
  if (!contentType.includes("json")) return response

  const parsed: unknown = await response
    .clone()
    .json()
    .catch(() => null)

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return response
  }

  const record = parsed as Record<string, unknown>
  if (!Object.hasOwn(record, "seed") || record.seed !== null) {
    return response
  }

  const withoutSeed = Object.fromEntries(
    Object.entries(record).filter(([key]) => key !== "seed")
  )
  const headers = new Headers(response.headers)
  headers.delete("content-length")
  return new Response(JSON.stringify(withoutSeed), {
    headers,
    status: response.status,
    statusText: response.statusText,
  })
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

    const response = await omitNullFalImageSeed(
      await falQueueAwareFetch(input, init)
    )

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
    client: createFal({ fetch: capturingFetch }),
    getDraftId: () => observed.draftId,
    getRequestPayload: () => observed.requestPayload,
  }
}

/**
 * Resolves the fal.ai API key the same way `@ai-sdk/fal` does
 * (`FAL_API_KEY`, then `FAL_KEY`).
 *
 * @throws When neither environment variable is set.
 */
export function getFalApiKey(): string {
  const apiKey = process.env.FAL_API_KEY || process.env.FAL_KEY
  if (!apiKey) {
    throw new Error(
      "fal.ai API key is missing. Set the FAL_API_KEY or FAL_KEY environment variable."
    )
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
