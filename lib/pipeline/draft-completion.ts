import { createDownload } from "ai"

import { fetchWithRetry } from "@/lib/utils"

import {
  BURST_VIDEO_POLL_INTERVAL_MS,
  DIRECTOR_DRAFT_COMPLETE_MODEL_IDS,
  DIRECTOR_UPSCALE_POLL_TIMEOUT_MS,
  DIRECTOR_UPSCALE_RESOLUTION,
  type DirectorDraftModelId,
  MAX_VIDEO_DOWNLOAD_BYTES,
  MediaCategory,
} from "./constants"
import { getFalApiKey, readFalQueueErrorMessage } from "./fal-client"
import { assertAllowedRemoteMediaUrl } from "./media-security"
import { persistGeneratedMedia } from "./media-storage"
import type { DirectorVariationNumber } from "./types"

const FAL_QUEUE_ORIGIN = "https://queue.fal.run"

const downloadVideo = createDownload({ maxBytes: MAX_VIDEO_DOWNLOAD_BYTES })

/** Options for {@link completeDirectorDraft}. */
export interface CompleteDirectorDraftOptions {
  /** Optional abort signal to cancel the completion request. */
  abortSignal?: AbortSignal
  /** fal.ai `draft_id` returned when the draft was rendered. */
  draftId: string
  /** fal.ai endpoint that rendered the draft; selects the matching completion endpoint. */
  draftModelId: DirectorDraftModelId
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video slot (`1`–`2`), used to name the persisted file. */
  variationNumber: DirectorVariationNumber
}

/** Result of {@link completeDirectorDraft}. */
export interface CompleteDirectorDraftResult {
  /** Public `/generated/...` URL of the persisted 1080p MP4. */
  videoUrl: string
}

interface FalQueueSubmitPayload {
  response_url?: string
  status_url?: string
}

interface FalQueueStatusPayload {
  error?: string
  status?: string
}

interface FalDraftCompleteResultPayload {
  video?: { url?: string }
}

/**
 * Rejects any queue URL that is not on `queue.fal.run`, so the API key is
 * never sent to a host named inside a response body.
 */
function assertFalQueueUrl(url: string | undefined, label: string): string {
  if (!url || new URL(url).origin !== FAL_QUEUE_ORIGIN) {
    throw new Error(`fal.ai returned an unexpected ${label}.`)
  }
  return url
}

/** Resolves after `ms`, or rejects with the abort reason as soon as `signal` aborts. */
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

/** Polls a queue `status_url` until the request completes, throwing if fal reports a failure. */
async function waitForQueueCompletion(options: {
  abortSignal?: AbortSignal
  headers: Record<string, string>
  statusUrl: string
}): Promise<void> {
  const { abortSignal, headers, statusUrl } = options
  const deadline = Date.now() + DIRECTOR_UPSCALE_POLL_TIMEOUT_MS

  for (;;) {
    const response = await fetchWithRetry(statusUrl, {
      headers,
      signal: abortSignal,
    })
    if (!response.ok) {
      throw new Error(await readFalQueueErrorMessage(response))
    }

    const status = (await response.json()) as FalQueueStatusPayload
    if (status.status === "COMPLETED") {
      if (status.error) throw new Error(status.error)
      return
    }

    if (Date.now() >= deadline) {
      throw new Error("Timed out waiting for the 1080p render.")
    }
    await sleep(BURST_VIDEO_POLL_INTERVAL_MS, abortSignal)
  }
}

/**
 * Completes a Seedance 2.5 draft at 1080p through fal's `draft/complete`
 * endpoint and persists the finished clip under the thread's Director folder.
 *
 * Calls the queue directly rather than through `@ai-sdk/fal`: the endpoint
 * accepts only `draft_id`, `resolution`, and `codec`, while the SDK always adds
 * prompt and aspect-ratio fields. Throws on any failure (expired draft, wrong
 * account, timeout), including when `abortSignal` aborts.
 *
 * @param options - Draft id, the endpoint that issued it, and file naming context.
 * @returns The local URL of the 1080p video.
 */
export async function completeDirectorDraft(
  options: CompleteDirectorDraftOptions
): Promise<CompleteDirectorDraftResult> {
  const { abortSignal, draftId, draftModelId, threadId, variationNumber } =
    options

  const authorization = { Authorization: `Key ${getFalApiKey()}` }
  const completeModelId = DIRECTOR_DRAFT_COMPLETE_MODEL_IDS[draftModelId]

  const payload = {
    draft_id: draftId,
    resolution: DIRECTOR_UPSCALE_RESOLUTION,
  }
  // Non-idempotent draft completion: retry at most once, and only on a
  // definite network error — a 5xx may still have enqueued the paid render.
  const submitResponse = await fetchWithRetry(
    `${FAL_QUEUE_ORIGIN}/${completeModelId}`,
    {
      body: JSON.stringify(payload),
      headers: { ...authorization, "Content-Type": "application/json" },
      method: "POST",
      signal: abortSignal,
    },
    { maxAttempts: 2, retryStatuses: false }
  )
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

  const resultResponse = await fetchWithRetry(responseUrl, {
    headers: authorization,
    signal: abortSignal,
  })
  if (!resultResponse.ok) {
    throw new Error(await readFalQueueErrorMessage(resultResponse))
  }

  const result = (await resultResponse.json()) as FalDraftCompleteResultPayload
  const remoteVideoUrl = result.video?.url
  if (!remoteVideoUrl) {
    throw new Error("fal.ai returned no video for the completed draft.")
  }
  assertAllowedRemoteMediaUrl(remoteVideoUrl)

  const { data, mediaType } = await downloadVideo({
    abortSignal,
    url: new URL(remoteVideoUrl),
  })

  const videoUrl = await persistGeneratedMedia({
    bytes: data,
    category: MediaCategory.Director,
    extension: "mp4",
    falPayload: payload,
    mediaType: mediaType || "video/mp4",
    prefix: `director-v${variationNumber}-${DIRECTOR_UPSCALE_RESOLUTION}`,
    threadId,
  })

  return { videoUrl }
}
