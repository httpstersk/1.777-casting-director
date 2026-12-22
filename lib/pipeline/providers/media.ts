import { createHash } from "node:crypto"

import { type ImageModelId, type VideoModelId } from "../constants"
import type { ProviderRun } from "./adapter"
import {
  getCapabilityEndpoint,
  getImageModelEndpoint,
  getVideoModelEndpoint,
  type ProviderCapability,
} from "./availability"
import {
  type MediaProviderId,
  MEDIA_PROVIDERS,
  DEFAULT_MEDIA_PROVIDER,
  type RemoteProviderId,
} from "./provider-ids"
import { getProviderAdapter } from "./registry"
import { resolveProviderApiKey } from "./provider-credentials"
import {
  buildDefaultSeedAudioInput,
  mapMediaInputs,
  type ProviderAudioRequest,
  type ProviderImageRequest,
  type ProviderMeshRequest,
  type ProviderVideoRequest,
} from "./requests"

const IMAGE_TIMEOUT_MS = 5 * 60_000
const UPLOAD_CACHE_TTL_MS = 10 * 60_000
const UPLOAD_CACHE_MAX_ENTRIES = 128

/** Hosted-input cache so six bursts that share one sheet upload it once. */
const uploadCache = new Map<string, { expires: number; url: Promise<string> }>()

function pruneUploadCache(now: number): void {
  for (const [key, entry] of uploadCache) {
    if (entry.expires <= now) uploadCache.delete(key)
  }
  while (uploadCache.size >= UPLOAD_CACHE_MAX_ENTRIES) {
    const oldest = uploadCache.keys().next()
    if (oldest.done) return
    uploadCache.delete(oldest.value)
  }
}

function raceAbort<T>(
  promise: Promise<T>,
  abortSignal?: AbortSignal
): Promise<T> {
  if (!abortSignal) return promise
  if (abortSignal.aborted) return Promise.reject(abortSignal.reason)
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortSignal.reason)
    abortSignal.addEventListener("abort", onAbort, { once: true })
    promise.then(
      (value) => {
        abortSignal.removeEventListener("abort", onAbort)
        resolve(value)
      },
      (error) => {
        abortSignal.removeEventListener("abort", onAbort)
        reject(error)
      }
    )
  })
}

function hostInput(
  provider: RemoteProviderId,
  value: string,
  abortSignal?: AbortSignal
): Promise<string> {
  const keyFingerprint = createHash("sha256")
    .update(resolveProviderApiKey(provider) ?? "")
    .digest("hex")
    .slice(0, 12)
  const key = `${provider}:${keyFingerprint}:${createHash("sha256").update(value).digest("hex")}`
  const now = Date.now()
  const cached = uploadCache.get(key)
  if (cached && cached.expires > now) return raceAbort(cached.url, abortSignal)

  pruneUploadCache(now)
  // Do not bind the shared cached upload to a single caller's AbortSignal,
  // or aborting one job would poison concurrent jobs sharing the same asset.
  const url = getProviderAdapter(provider).prepareInput(
    value,
    AbortSignal.timeout(IMAGE_TIMEOUT_MS)
  )
  uploadCache.set(key, { expires: now + UPLOAD_CACHE_TTL_MS, url })
  url.catch(() => {
    if (uploadCache.get(key)?.url === url) uploadCache.delete(key)
  })
  return raceAbort(url, abortSignal)
}

/** A finished image or video, in the shape the callers persist. */
export interface ProviderMediaResult {
  bytes: Uint8Array
  endpointId: string
  mediaType: string
  requestPayload: unknown
}

function unavailable(provider: MediaProviderId, what: string): Error {
  return new Error(
    `${what} is not available on ${MEDIA_PROVIDERS[provider].label}.`
  )
}

function toResult(run: ProviderRun): ProviderMediaResult {
  return {
    bytes: run.bytes,
    endpointId: run.endpointId,
    mediaType: run.mediaType,
    requestPayload: run.requestPayload,
  }
}

/** Resolves a provider-level capability to its adapter and endpoint, or throws when the provider lacks it. */
function resolveCapability(
  provider: MediaProviderId,
  capability: ProviderCapability,
  what: string
) {
  const endpointId =
    provider === DEFAULT_MEDIA_PROVIDER
      ? undefined
      : getCapabilityEndpoint(provider, capability)
  if (provider === DEFAULT_MEDIA_PROVIDER || !endpointId) {
    throw unavailable(provider, what)
  }
  return { adapter: getProviderAdapter(provider), endpointId }
}

/** Generates one reference-guided image on a remote provider. */
export async function generateProviderImage(options: {
  abortSignal?: AbortSignal
  model: ImageModelId
  provider: RemoteProviderId
  request: ProviderImageRequest
}): Promise<ProviderMediaResult> {
  const { abortSignal, model, provider, request } = options
  const endpointId = getImageModelEndpoint(provider, model)
  if (!endpointId) throw unavailable(provider, "This image model")

  const adapter = getProviderAdapter(provider)
  const input = await mapMediaInputs(
    adapter.buildImageInput(model, request),
    (value) => hostInput(provider, value, abortSignal)
  )
  return toResult(
    await adapter.run({
      abortSignal,
      endpointId,
      input,
      kind: "image",
      timeoutMs: IMAGE_TIMEOUT_MS,
    })
  )
}

/** A finished video, plus the draft id when the render was a Kling draft. */
export interface ProviderVideoResult extends ProviderMediaResult {
  draftId?: string
}

/** Renders one video clip on a remote provider from fal-shaped options. */
export async function generateProviderVideo(options: {
  abortSignal?: AbortSignal
  captureDraftId: boolean
  model: VideoModelId
  pollIntervalMs?: number
  provider: RemoteProviderId
  request: ProviderVideoRequest
  timeoutMs: number
}): Promise<ProviderVideoResult> {
  const { abortSignal, model, provider, request, timeoutMs } = options
  const endpointId = getVideoModelEndpoint(provider, model)
  if (!endpointId) throw unavailable(provider, "This video model")

  const adapter = getProviderAdapter(provider)
  const input = await mapMediaInputs(
    adapter.buildVideoInput(model, request),
    (value) => hostInput(provider, value, abortSignal)
  )
  const run = await adapter.run({
    abortSignal,
    endpointId,
    input,
    kind: "video",
    pollIntervalMs: options.pollIntervalMs,
    timeoutMs,
  })
  return {
    ...toResult(run),
    draftId: options.captureDraftId ? run.draftId : undefined,
  }
}

/** Completes a Kling 480p draft at 1080p on the provider that rendered it. */
export async function completeProviderDraft(options: {
  abortSignal?: AbortSignal
  draftId: string
  provider: MediaProviderId
  timeoutMs: number
}): Promise<ProviderMediaResult> {
  const { adapter, endpointId } = resolveCapability(
    options.provider,
    "draftUpscale",
    "Draft upscaling"
  )
  if (!adapter.buildDraftCompletionInput) {
    throw unavailable(options.provider, "Draft upscaling")
  }
  return toResult(
    await adapter.run({
      abortSignal: options.abortSignal,
      endpointId,
      input: adapter.buildDraftCompletionInput(options.draftId),
      kind: "video",
      timeoutMs: options.timeoutMs,
    })
  )
}

/** Generates a voice audition clip (Seed Audio 1.5) on a provider that offers voice design. */
export async function generateProviderAudio(options: {
  abortSignal?: AbortSignal
  provider: MediaProviderId
  request: ProviderAudioRequest
  timeoutMs: number
}): Promise<ProviderMediaResult> {
  const { adapter, endpointId } = resolveCapability(
    options.provider,
    "voiceDesign",
    "Voice design"
  )
  const input = adapter.buildAudioInput
    ? adapter.buildAudioInput(options.request)
    : buildDefaultSeedAudioInput(options.request)
  return toResult(
    await adapter.run({
      abortSignal: options.abortSignal,
      endpointId,
      input,
      kind: "audio",
      timeoutMs: options.timeoutMs,
    })
  )
}

/** Builds a 3D previz GLB mesh on a remote provider that offers `previzMesh`. */
export async function generateProviderMesh(options: {
  abortSignal?: AbortSignal
  pollIntervalMs?: number
  provider: MediaProviderId
  request: ProviderMeshRequest
  timeoutMs: number
}): Promise<ProviderMediaResult> {
  const { adapter, endpointId } = resolveCapability(
    options.provider,
    "previzMesh",
    "3D mesh generation"
  )
  if (!adapter.buildMeshInput || options.provider === DEFAULT_MEDIA_PROVIDER) {
    throw unavailable(options.provider, "3D mesh generation")
  }
  const remoteProvider = options.provider
  const input = await mapMediaInputs(
    adapter.buildMeshInput(options.request),
    (value) => hostInput(remoteProvider, value, options.abortSignal)
  )
  return toResult(
    await adapter.run({
      abortSignal: options.abortSignal,
      endpointId,
      input,
      kind: "3d",
      pollIntervalMs: options.pollIntervalMs,
      timeoutMs: options.timeoutMs,
    })
  )
}

/** Uploads media to the active provider's storage and returns a URL its models can read. */
export async function uploadProviderMedia(options: {
  abortSignal?: AbortSignal
  bytes: Uint8Array
  contentType: string
  fileName: string
  provider: RemoteProviderId
}): Promise<string> {
  const { provider, ...rest } = options
  return getProviderAdapter(provider).upload(rest)
}
