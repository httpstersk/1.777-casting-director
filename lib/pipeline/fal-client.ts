import { createFal } from "@ai-sdk/fal"

const FAL_QUEUE_BYTEDANCE_WRONG_PREFIX =
  "https://queue.fal.run/fal-ai/bytedance/"
const FAL_QUEUE_BYTEDANCE_ROOT_PREFIX = "https://queue.fal.run/bytedance/"
const FAL_QUEUE_ORIGIN_PREFIX = "https://queue.fal.run/"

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
  let parsed: FalQueueErrorPayload | null = null
  try {
    parsed = JSON.parse(rawText) as FalQueueErrorPayload
  } catch {
    // Non-JSON upstream error body; normalize below so `response.clone().json()` in FalVideoModel does not throw.
  }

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
      ...(parsed && typeof parsed === "object" ? parsed : {}),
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
 * Custom fetch wrapper for `@ai-sdk/fal` that rewrites misrouted queue URLs
 * ({@link rewriteFalQueueUrl}) and normalizes FastAPI error payloads
 * ({@link normalizeFalQueueErrorResponse}) on `queue.fal.run`.
 */
export const falQueueAwareFetch: typeof fetch = async (input, init) => {
  const rawUrl =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url

  const resolvedUrl = rewriteFalQueueUrl(rawUrl)
  const resolvedInput =
    resolvedUrl === rawUrl ? input : withResolvedUrl(input, resolvedUrl)

  const response = await fetch(resolvedInput, init)

  if (response.ok || !resolvedUrl.startsWith(FAL_QUEUE_ORIGIN_PREFIX)) {
    return response
  }

  return normalizeFalQueueErrorResponse(response)
}

/** Configured `@ai-sdk/fal` provider instance used across all image and video tools. */
export const falClient = createFal({
  fetch: falQueueAwareFetch,
})
