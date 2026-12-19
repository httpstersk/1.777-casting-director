import type { CanvasStepId } from "@/lib/atoms"
import {
  DEFAULT_VIDEO_MODEL,
  type ImageModelId,
  resolveImageModelOption,
  resolveVideoModelOption,
  type VideoModelId,
} from "@/lib/pipeline/constants"
import {
  getImageModelEndpoint,
  getVideoModelEndpoint,
} from "@/lib/pipeline/providers/availability"
import {
  MEDIA_PROVIDERS,
  type MediaProviderId,
} from "@/lib/pipeline/providers/provider-ids"

import { buildFalModelUrl, resolveStepFalModel, type StepFalModelInfo } from "./fal-links"

/** Link to one model on the provider's site (Pika API lists models in one catalog page). */
export function buildProviderModelUrl(
  provider: MediaProviderId,
  endpointId: string
): string {
  if (provider === "fal") return buildFalModelUrl(endpointId)
  if (provider === "replicate") return `${MEDIA_PROVIDERS.replicate.homeUrl}/${endpointId}`
  return `${MEDIA_PROVIDERS.pika.homeUrl}/models`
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
        ? undefined
        : resolveVideoEndpoint(provider, videoModel)
  if (!endpointId) return null
  return {
    ...base,
    endpointId,
    url: buildProviderModelUrl(provider, endpointId),
  }
}
