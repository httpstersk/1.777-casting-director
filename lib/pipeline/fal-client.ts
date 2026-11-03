import { createFal } from "@ai-sdk/fal"

/**
 * Custom fetch wrapper for `@ai-sdk/fal` that handles top-level namespace
 * differences on `queue.fal.run`.
 *
 * `@ai-sdk/fal`'s `FalVideoModel` always prefixes queue URLs with `/fal-ai/`.
 * Partner endpoints such as `bytedance/seedance-2.5/reference-to-video` may be
 * mounted directly under `https://queue.fal.run/bytedance/...`. When the
 * `/fal-ai/bytedance/...` route returns 404, this wrapper transparently retries
 * against the root `/bytedance/...` queue route.
 */
export const falQueueAwareFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init)
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url

  if (
    response.status === 404 &&
    url.startsWith("https://queue.fal.run/fal-ai/bytedance/")
  ) {
    const fallbackUrl = url.replace(
      "https://queue.fal.run/fal-ai/bytedance/",
      "https://queue.fal.run/bytedance/"
    )
    return fetch(fallbackUrl, init)
  }

  return response
}

/** Configured `@ai-sdk/fal` provider instance used across all image and video tools. */
export const falClient = createFal({
  fetch: falQueueAwareFetch,
})
