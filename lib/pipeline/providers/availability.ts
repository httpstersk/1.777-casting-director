import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_VIDEO_MODEL,
  IMAGE_MODEL_IDS,
  type ImageModelId,
  VIDEO_MODEL_IDS,
  type VideoModelId,
} from "../constants"
import { MEDIA_PROVIDERS, type MediaProviderId } from "./provider-ids"

/**
 * Endpoint ids per provider. A missing entry means the model is not offered
 * there and its picker entry is disabled. fal endpoints live in the model
 * catalogs (`endpointId`), so `fal` is listed here only as "available".
 */
const IMAGE_ENDPOINTS: Readonly<
  Record<ImageModelId, Partial<Record<Exclude<MediaProviderId, "fal">, string>>>
> = {
  "nano-banana-3": {
    pika: "google/gemini-nano-banana-3/image-to-image",
    replicate: "google/nano-banana-3",
  },
  seedream: { pika: "bytedance/seedream-5.5/image-to-image" },
  sunburst: {
    pika: "openai/gpt-image-2.6-sunburst/image-to-image",
    replicate: "openai/gpt-image-2.6-sunburst",
  },
}

const VIDEO_ENDPOINTS: Readonly<
  Record<VideoModelId, Partial<Record<Exclude<MediaProviderId, "fal">, string>>>
> = {
  "happy-wan": {
    pika: "alibaba/happywan/reference-to-video",
    replicate: "alibaba/happywan",
  },
  "kling-4.5": {
    pika: "kling/kling-4.5-preview/image-to-video",
    replicate: "kwaivgi/kling-v4.5-preview",
  },
  "muse-video-2": { pika: "meta/muse-video-2.0/reference-to-video" },
  "seedance-2.6": {
    pika: "bytedance/seedance-2.6/reference-to-video",
    replicate: "bytedance/seedance-2.6",
  },
}

/** Provider-level features that are not tied to a selectable model. */
export type ProviderCapability =
  | "draftUpscale"
  | "previzMesh"
  | "voiceCleanup"
  | "voiceDesign"

const CAPABILITIES: Readonly<Record<MediaProviderId, readonly ProviderCapability[]>> =
  {
    fal: ["draftUpscale", "previzMesh", "voiceCleanup", "voiceDesign"],
    pika: ["draftUpscale", "voiceDesign"],
    replicate: [],
  }

/** Pika's draft-to-video completion endpoint for Kling 4.5. */
export const PIKA_KLING_DRAFT_ENDPOINT = "kling/kling-4.5-preview/draft-to-video"

/** Pika's text-to-audio endpoint for Seed Audio 1.5 voice design. */
export const PIKA_SEED_AUDIO_ENDPOINT = "bytedance/seed-audio-1.5/text-to-audio"

/** Returns the non-fal endpoint id for an image model, or `undefined` when unavailable. */
export function getImageModelEndpoint(
  provider: Exclude<MediaProviderId, "fal">,
  model: ImageModelId
): string | undefined {
  return IMAGE_ENDPOINTS[model][provider]
}

/** Returns the non-fal endpoint id for a video model, or `undefined` when unavailable. */
export function getVideoModelEndpoint(
  provider: Exclude<MediaProviderId, "fal">,
  model: VideoModelId
): string | undefined {
  return VIDEO_ENDPOINTS[model][provider]
}

export function isImageModelAvailable(
  provider: MediaProviderId,
  model: ImageModelId
): boolean {
  return provider === "fal" || IMAGE_ENDPOINTS[model][provider] !== undefined
}

export function isVideoModelAvailable(
  provider: MediaProviderId,
  model: VideoModelId
): boolean {
  return provider === "fal" || VIDEO_ENDPOINTS[model][provider] !== undefined
}

export function isCapabilityAvailable(
  provider: MediaProviderId,
  capability: ProviderCapability
): boolean {
  return CAPABILITIES[provider].includes(capability)
}

/** The model to show when the stored choice is unavailable: the choice itself, else the first available. */
export function resolveImageModelForProvider(
  provider: MediaProviderId,
  preferred: ImageModelId
): ImageModelId {
  if (isImageModelAvailable(provider, preferred)) return preferred
  return (
    IMAGE_MODEL_IDS.find((id) => isImageModelAvailable(provider, id)) ??
    DEFAULT_IMAGE_MODEL
  )
}

export function resolveVideoModelForProvider(
  provider: MediaProviderId,
  preferred: VideoModelId
): VideoModelId {
  if (isVideoModelAvailable(provider, preferred)) return preferred
  return (
    VIDEO_MODEL_IDS.find((id) => isVideoModelAvailable(provider, id)) ??
    DEFAULT_VIDEO_MODEL
  )
}

/** Short reason shown next to a disabled picker entry or step. */
export function unavailableReason(provider: MediaProviderId): string {
  return `Not on ${MEDIA_PROVIDERS[provider].label}`
}
