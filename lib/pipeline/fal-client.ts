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
 * Custom fetch wrapper for `@ai-sdk/fal` that handles top-level namespace
 * differences and FastAPI error payload shapes on `queue.fal.run`.
 *
 * 1. `@ai-sdk/fal`'s `FalVideoModel` unconditionally prefixes queue submission
 *    URLs with `/fal-ai/`. Partner endpoints such as
 *    `bytedance/seedance-2.5/us/reference-to-video` are mounted directly at
 *    `https://queue.fal.run/bytedance/...`. Sending a POST to
 *    `/fal-ai/bytedance/seedance-2.5/...` enqueues the job on the legacy
 *    `fal-ai/bytedance` app (returning HTTP 200), which later fails in the
 *    worker with `"Path /seedance-2.5/... not found"`. This wrapper rewrites
 *    `/fal-ai/bytedance/` to `/bytedance/` before dispatching the request.
 * 2. `@ai-sdk/fal`'s `FalVideoModel` expects error responses to match
 *    `{ error: { message, code } }`, whereas `queue.fal.run` returns FastAPI
 *    `{ detail: ... }` payloads. For non-OK responses (other than the polling
 *    sentinel `"Request is still in progress"`), this wrapper normalizes the
 *    payload so `@ai-sdk/fal` surfaces the exact error message.
 */
export const falQueueAwareFetch: typeof fetch = async (input, init) => {
  const rawUrl =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url

  const resolvedUrl = rawUrl.startsWith(FAL_QUEUE_BYTEDANCE_WRONG_PREFIX)
    ? rawUrl.replace(
        FAL_QUEUE_BYTEDANCE_WRONG_PREFIX,
        FAL_QUEUE_BYTEDANCE_ROOT_PREFIX
      )
    : rawUrl

  const resolvedInput =
    resolvedUrl === rawUrl
      ? input
      : typeof input === "string"
        ? resolvedUrl
        : input instanceof URL
          ? new URL(resolvedUrl)
          : new Request(resolvedUrl, input)

  const response = await fetch(resolvedInput, init)

  if (response.ok || !resolvedUrl.startsWith(FAL_QUEUE_ORIGIN_PREFIX)) {
    return response
  }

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

/** Configured `@ai-sdk/fal` provider instance used across all image and video tools. */
export const falClient = createFal({
  fetch: falQueueAwareFetch,
})
