import {
  isCapabilityAvailable,
  isImageModelAvailable,
  isVideoModelAvailable,
  type ProviderCapability,
} from "@/lib/pipeline/providers/availability"
import { enterMediaProvider } from "@/lib/pipeline/providers/context"
import {
  MEDIA_PROVIDERS,
  type MediaProviderId,
  resolveMediaProviderId,
} from "@/lib/pipeline/providers/provider-ids"
import type { ImageModelId, VideoModelId } from "@/lib/pipeline/constants"

import { jsonError } from "./route-helpers"

/** Request fields that pick a provider and the models and features it must offer. */
export interface MediaRequestFields {
  imageModel?: ImageModelId
  mediaProvider?: MediaProviderId
  videoModel?: VideoModelId
}

/** Outcome of {@link guardMediaRequest}: the provider to run on, or a 400 to return. */
export type MediaRequestGuard =
  | { enter: () => void; provider: MediaProviderId; response?: undefined }
  | { enter?: undefined; provider?: undefined; response: Response }

/**
 * Rejects a request whose model or required capability is missing on the
 * chosen provider, so nothing is billed for work that cannot run. On success
 * `enter()` makes that provider active for the rest of the handler.
 */
export function guardMediaRequest(
  data: MediaRequestFields,
  requires: readonly ProviderCapability[] = []
): MediaRequestGuard {
  const provider = resolveMediaProviderId(data.mediaProvider)
  const label = MEDIA_PROVIDERS[provider].label

  if (data.imageModel && !isImageModelAvailable(provider, data.imageModel)) {
    return {
      response: jsonError(400, `The selected image model is not available on ${label}.`),
    }
  }
  if (data.videoModel && !isVideoModelAvailable(provider, data.videoModel)) {
    return {
      response: jsonError(400, `The selected video model is not available on ${label}.`),
    }
  }
  const missing = requires.find((capability) => !isCapabilityAvailable(provider, capability))
  if (missing) {
    return { response: jsonError(400, `This step is not available on ${label}.`) }
  }

  return { enter: () => enterMediaProvider(provider), provider }
}
