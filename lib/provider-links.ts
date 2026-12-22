import type { CanvasStepId } from "@/lib/atoms"
import {
  DEFAULT_VIDEO_MODEL,
  type ImageModelId,
  resolveImageModelOption,
  resolveVideoModelOption,
  type VideoModelId,
} from "@/lib/pipeline/constants"
import {
  getCapabilityEndpoint,
  getImageModelEndpoint,
  getVideoModelEndpoint,
} from "@/lib/pipeline/providers/availability"
import {
  MEDIA_PROVIDERS,
  type MediaProviderId,
} from "@/lib/pipeline/providers/provider-ids"

import { buildFalModelUrl, resolveStepFalModel, type StepFalModelInfo } from "./fal-links"

/** Link to one model on the provider's site (some providers list models on one catalog page). */
export function buildProviderModelUrl(
  provider: MediaProviderId,
  endpointId: string
): string {
  const { modelUrl } = MEDIA_PROVIDERS[provider]
  return modelUrl ? modelUrl(endpointId) : buildFalModelUrl(endpointId)
}

/** The endpoint id a model runs on for `provider`, or `undefined` when it is unavailable there. */
export function resolveImageEndpoint(
  provider: MediaProviderId,
  model: ImageModelId
): string | undefined {
  return provider === "fal"
    ? resolveImageModelOption(model).endpointId
    : getImageModelEndpoint(provider, model)
}

export function resolveVideoEndpoint(
  provider: MediaProviderId,
  model: VideoModelId
): string | undefined {
  return provider === "fal"
    ? resolveVideoModelOption(model).endpointId
    : getVideoModelEndpoint(provider, model)
}

/**
 * The model powering `stepId` on `provider`. fal keeps its richer step notes;
 * other providers reuse them with their own endpoint and page.
 */
export function resolveStepProviderModel(
  provider: MediaProviderId,
  stepId: CanvasStepId,
  imageModel: ImageModelId,
  videoModel: VideoModelId = DEFAULT_VIDEO_MODEL
): StepFalModelInfo | null {
  const base = resolveStepFalModel(stepId, imageModel, videoModel)
  if (!base || provider === "fal") return base

  const endpointId =
    stepId === "casting" || stepId === "sheets"
      ? resolveImageEndpoint(provider, imageModel)
      : stepId === "previz"
        ? getCapabilityEndpoint(provider, "previzMesh")
        : resolveVideoEndpoint(provider, videoModel)
  if (!endpointId) return null
  return {
    ...base,
    endpointId,
    url: buildProviderModelUrl(provider, endpointId),
  }
}
