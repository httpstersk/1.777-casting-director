import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_VIDEO_MODEL,
  IMAGE_MODEL_IDS,
  type ImageModelId,
  VIDEO_MODEL_IDS,
  type VideoModelId,
} from "../constants"
import {
  DEFAULT_MEDIA_PROVIDER,
  MEDIA_PROVIDERS,
  type MediaProviderId,
  type RemoteProviderId,
} from "./provider-ids"

function isRemote(provider: MediaProviderId): provider is RemoteProviderId {
  return provider !== DEFAULT_MEDIA_PROVIDER
}

/** Provider-level features that are not tied to a selectable model. */
export type ProviderCapability =
  | "draftUpscale"
  | "previzMesh"
  | "voiceCleanup"
  | "voiceDesign"

/** What one remote provider offers. A missing entry means "not offered there"; its picker entry is disabled. */
interface ProviderCatalog {
  capabilities: Partial<Record<ProviderCapability, string>>
  image: Partial<Record<ImageModelId, string>>
  video: Partial<Record<VideoModelId, string>>
}

/** Seed Audio 1.5 text-to-audio, the voice design model on every provider that has voices. */
const SEED_AUDIO = "bytedance/seed-audio-1.5/text-to-audio"

/**
 * Endpoint ids per remote provider. fal endpoints live in the model catalogs
 * (`endpointId`) and its capabilities in {@link FAL_CAPABILITIES}.
 */
const CATALOGS: Readonly<Record<RemoteProviderId, ProviderCatalog>> = {
  krea: {
    capabilities: {
      draftUpscale: "video/kling/kling-4-5-preview",
      previzMesh: "3d/tencent/hunyuan3d-3.1-pro",
      voiceDesign: "audio/bytedance/seed-audio-1.5",
    },
    image: {
      "nano-banana-3": "image/google/nano-banana-3",
      seedream: "image/bytedance/seedream-5-5",
      sunburst: "image/openai/gpt-image-2.6-sunburst",
    },
    video: {
      "happy-wan": "video/alibaba/happywan",
      "kling-4.5": "video/kling/kling-4-5-preview",
      "muse-video-2": "video/meta/muse-video-2",
      "seedance-2.6": "video/bytedance/seedance-2-6",
    },
  },
  pika: {
    capabilities: {
      draftUpscale: "kling/kling-4.5-preview/draft-to-video",
      voiceDesign: SEED_AUDIO,
    },
    image: {
      "nano-banana-3": "google/gemini-nano-banana-3/image-to-image",
      seedream: "bytedance/seedream-5.5/image-to-image",
      sunburst: "openai/gpt-image-2.6-sunburst/image-to-image",
    },
    video: {
      "happy-wan": "alibaba/happywan/reference-to-video",
      "kling-4.5": "kling/kling-4.5-preview/image-to-video",
      "muse-video-2": "meta/muse-video-2.0/reference-to-video",
      "seedance-2.6": "bytedance/seedance-2.6/reference-to-video",
    },
  },
  replicate: {
    capabilities: {},
    image: {
      "nano-banana-3": "google/nano-banana-3",
      sunburst: "openai/gpt-image-2.6-sunburst",
    },
    video: {
      "happy-wan": "alibaba/happywan",
      "kling-4.5": "kwaivgi/kling-v4.5-preview",
      "seedance-2.6": "bytedance/seedance-2.6",
    },
  },
  sunra: {
    capabilities: {
      draftUpscale: "kling/kling-v4.5/draft-to-video",
      voiceDesign: SEED_AUDIO,
    },
    image: {
      "nano-banana-3": "google/gemini-nano-banana-3/image-editing",
      seedream: "bytedance/seedream-5.5/image-editing",
      sunburst: "openai/gpt-image-2.6-sunburst/image-editing",
    },
    video: {
      "happy-wan": "alibaba/happywan/generate",
      "kling-4.5": "kling/kling-v4.5/image-to-video",
      "muse-video-2": "meta/muse-video-2/reference-to-video",
      "seedance-2.6": "bytedance/seedance-2.6/reference-to-video",
    },
  },
}

const FAL_CAPABILITIES: readonly ProviderCapability[] = [
  "draftUpscale",
  "previzMesh",
  "voiceCleanup",
  "voiceDesign",
]

/** Returns a remote provider's endpoint id for an image model, or `undefined` when unavailable. */
export function getImageModelEndpoint(
  provider: RemoteProviderId,
  model: ImageModelId
): string | undefined {
  return CATALOGS[provider].image[model]
}

/** Returns a remote provider's endpoint id for a video model, or `undefined` when unavailable. */
export function getVideoModelEndpoint(
  provider: RemoteProviderId,
  model: VideoModelId
): string | undefined {
  return CATALOGS[provider].video[model]
}

/** Returns a remote provider's endpoint id for a capability, or `undefined` when unavailable. */
export function getCapabilityEndpoint(
  provider: RemoteProviderId,
  capability: ProviderCapability
): string | undefined {
  return CATALOGS[provider].capabilities[capability]
}

export function isImageModelAvailable(
  provider: MediaProviderId,
  model: ImageModelId
): boolean {
  return !isRemote(provider) || getImageModelEndpoint(provider, model) !== undefined
}

export function isVideoModelAvailable(
  provider: MediaProviderId,
  model: VideoModelId
): boolean {
  return !isRemote(provider) || getVideoModelEndpoint(provider, model) !== undefined
}

export function isCapabilityAvailable(
  provider: MediaProviderId,
  capability: ProviderCapability
): boolean {
  return isRemote(provider)
    ? getCapabilityEndpoint(provider, capability) !== undefined
    : FAL_CAPABILITIES.includes(capability)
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
