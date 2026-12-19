import { createHash } from "node:crypto"

import { type ImageModelId, type VideoModelId } from "../constants"
import {
  getImageModelEndpoint,
  getVideoModelEndpoint,
  PIKA_KLING_DRAFT_ENDPOINT,
  PIKA_SEED_AUDIO_ENDPOINT,
} from "./availability"
import { runPikaModel, uploadToPika, preparePikaInput } from "./pika"
import type { MediaProviderId } from "./provider-ids"
import { MEDIA_PROVIDERS } from "./provider-ids"
import { prepareReplicateInput, runReplicateModel, uploadToReplicate } from "./replicate"
import {
  buildProviderImageInput,
  buildProviderVideoInput,
  mapMediaInputs,
  type ProviderImageRequest,
  type ProviderVideoRequest,
} from "./requests"

type NonFal = Exclude<MediaProviderId, "fal">

const IMAGE_TIMEOUT_MS = 5 * 60_000
const UPLOAD_CACHE_TTL_MS = 10 * 60_000

/** Hosted-input cache so six bursts that share one sheet upload it once. */
const uploadCache = new Map<string, { expires: number; url: Promise<string> }>()

function hostInput(
  provider: NonFal,
  value: string,
  abortSignal?: AbortSignal
): Promise<string> {
  const key = `${provider}:${createHash("sha256").update(value).digest("hex")}`
  const now = Date.now()
  const cached = uploadCache.get(key)
  if (cached && cached.expires > now) return cached.url

  const url =
    provider === "pika"
      ? preparePikaInput(value, abortSignal)
      : prepareReplicateInput(value, abortSignal)
  uploadCache.set(key, { expires: now + UPLOAD_CACHE_TTL_MS, url })
  url.catch(() => uploadCache.delete(key))
  return url
}

/** A finished image or video, in the shape the callers persist. */
export interface ProviderMediaResult {
  bytes: Uint8Array
  endpointId: string
  mediaType: string
  requestPayload: unknown
}

function unavailable(provider: MediaProviderId, what: string): Error {
  return new Error(`${what} is not available on ${MEDIA_PROVIDERS[provider].label}.`)
}

/** Generates one reference-guided image on Replicate or Pika API. */
export async function generateProviderImage(options: {
  abortSignal?: AbortSignal
  model: ImageModelId
  provider: NonFal
  request: ProviderImageRequest
}): Promise<ProviderMediaResult> {
  const { abortSignal, model, provider, request } = options
  const endpointId = getImageModelEndpoint(provider, model)
  if (!endpointId) throw unavailable(provider, "This image model")

  const input = await mapMediaInputs(
    buildProviderImageInput(provider, model, request),
    (value) => hostInput(provider, value, abortSignal)
  )
  const run =
    provider === "pika"
      ? await runPikaModel({ abortSignal, endpointId, input, kind: "image", timeoutMs: IMAGE_TIMEOUT_MS })
      : await runReplicateModel({ abortSignal, endpointId, input, timeoutMs: IMAGE_TIMEOUT_MS })
  return {
    bytes: run.bytes,
    endpointId,
    mediaType: run.mediaType,
    requestPayload: run.requestPayload,
  }
}

/** A finished video, plus the draft id when the render was a Kling draft. */
export interface ProviderVideoResult extends ProviderMediaResult {
  draftId?: string
}

/** Renders one video clip on Replicate or Pika API from fal-shaped options. */
export async function generateProviderVideo(options: {
  abortSignal?: AbortSignal
  captureDraftId: boolean
  model: VideoModelId
  pollIntervalMs?: number
  provider: NonFal
  request: ProviderVideoRequest
  timeoutMs: number
}): Promise<ProviderVideoResult> {
  const { abortSignal, model, provider, request, timeoutMs } = options
  const endpointId = getVideoModelEndpoint(provider, model)
  if (!endpointId) throw unavailable(provider, "This video model")

  const input = await mapMediaInputs(
    buildProviderVideoInput(provider, model, request),
    (value) => hostInput(provider, value, abortSignal)
  )
  if (provider === "pika") {
    const run = await runPikaModel({
      abortSignal,
      endpointId,
      input,
      kind: "video",
      pollIntervalMs: options.pollIntervalMs,
      timeoutMs,
    })
    return {
      bytes: run.bytes,
      draftId: options.captureDraftId ? run.jobId : undefined,
      endpointId,
      mediaType: run.mediaType,
      requestPayload: run.requestPayload,
    }
  }

  const run = await runReplicateModel({
    abortSignal,
    endpointId,
    input,
    pollIntervalMs: options.pollIntervalMs,
    timeoutMs,
  })
  return {
    bytes: run.bytes,
    endpointId,
    mediaType: run.mediaType,
    requestPayload: run.requestPayload,
  }
}

/** Completes a Kling 480p draft at 1080p on Pika API (`draft_job_id` is the draft's job id). */
export async function completeProviderDraft(options: {
  abortSignal?: AbortSignal
  draftId: string
  provider: MediaProviderId
  timeoutMs: number
}): Promise<ProviderMediaResult> {
  if (options.provider !== "pika") {
    throw unavailable(options.provider, "Draft upscaling")
  }
  const input = { draft_job_id: options.draftId }
  const run = await runPikaModel({
    abortSignal: options.abortSignal,
    endpointId: PIKA_KLING_DRAFT_ENDPOINT,
    input,
    kind: "video",
    timeoutMs: options.timeoutMs,
  })
  return {
    bytes: run.bytes,
    endpointId: PIKA_KLING_DRAFT_ENDPOINT,
    mediaType: run.mediaType,
    requestPayload: run.requestPayload,
  }
}

/** Generates a voice audition clip on Pika API (Seed Audio 1.5). */
export async function generateProviderAudio(options: {
  abortSignal?: AbortSignal
  input: Record<string, unknown>
  provider: MediaProviderId
  timeoutMs: number
}): Promise<ProviderMediaResult> {
  if (options.provider !== "pika") {
    throw unavailable(options.provider, "Voice design")
  }
  const run = await runPikaModel({
    abortSignal: options.abortSignal,
    endpointId: PIKA_SEED_AUDIO_ENDPOINT,
    input: options.input,
    kind: "audio",
    timeoutMs: options.timeoutMs,
  })
  return {
    bytes: run.bytes,
    endpointId: PIKA_SEED_AUDIO_ENDPOINT,
    mediaType: run.mediaType,
    requestPayload: run.requestPayload,
  }
}

/** Uploads media to the active provider's storage and returns a URL its models can read. */
export async function uploadProviderMedia(options: {
  abortSignal?: AbortSignal
  bytes: Uint8Array
  contentType: string
  fileName: string
  provider: NonFal
}): Promise<string> {
  const { provider, ...rest } = options
  return provider === "pika" ? uploadToPika(rest) : uploadToReplicate(rest)
}

