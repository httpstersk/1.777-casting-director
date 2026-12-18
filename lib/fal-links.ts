import type { CanvasStepId } from "@/lib/atoms"
import {
  DEFAULT_VIDEO_MODEL,
  type ImageModelId,
  PREVIZ_MODEL_ENDPOINT,
  resolveImageModelOption,
  resolveVideoModelOption,
  type VideoModelId,
} from "@/lib/pipeline/constants"

/** Canonical fal.ai homepage URL used for attribution links. */
export const FAL_HOME_URL = "https://fal.ai"

/** Canonical fal.ai dashboard page where users create and manage API keys. */
export const FAL_KEYS_URL = "https://fal.ai/dashboard/keys"

/** Metadata for a fal.ai model powering one canvas pipeline step. */
export interface StepFalModelInfo {
  /** Exact fal.ai endpoint identifier. */
  endpointId: string
  /** Human-readable model name shown in UI links. */
  label: string
  /** Optional short qualifier (e.g. modality or draft/upscale role). */
  note?: string
  /** Direct link to the model page on fal.ai. */
  url: string
}

/** Builds a direct fal.ai model page URL from an endpoint identifier. */
export function buildFalModelUrl(endpointId: string): string {
  return `${FAL_HOME_URL}/models/${endpointId}`
}

/**
 * Returns the primary fal.ai model powering `stepId`, or `null` for steps that
 * do not call fal media endpoints directly.
 */
export function resolveStepFalModel(
  stepId: CanvasStepId,
  imageModel: ImageModelId,
  videoModel: VideoModelId = DEFAULT_VIDEO_MODEL
): StepFalModelInfo | null {
  switch (stepId) {
    case "casting":
    case "sheets": {
      const option = resolveImageModelOption(imageModel)
      return {
        endpointId: option.endpointId,
        label: option.longLabel,
        note: stepId === "casting" ? "10× portrait casting" : "16:9 turnaround",
        url: buildFalModelUrl(option.endpointId),
      }
    }
    case "videoSheets": {
      const option = resolveVideoModelOption(videoModel)
      return {
        endpointId: option.endpointId,
        label: option.longLabel,
        note: "10s video sheets + Seed Audio 1.5",
        url: buildFalModelUrl(option.endpointId),
      }
    }
    case "previz":
      return {
        endpointId: PREVIZ_MODEL_ENDPOINT,
        label: "Hunyuan3D v3",
        note: "Optional 3D meshes",
        url: buildFalModelUrl(PREVIZ_MODEL_ENDPOINT),
      }
    case "bursts": {
      const option = resolveVideoModelOption(videoModel)
      return {
        endpointId: option.endpointId,
        label: option.longLabel,
        note:
          option.inputMode === "image-to-video"
            ? "5s image-to-video bursts"
            : "5s multi-cam bursts",
        url: buildFalModelUrl(option.endpointId),
      }
    }
    case "director": {
      const option = resolveVideoModelOption(videoModel)
      return {
        endpointId: option.endpointId,
        label: option.longLabel,
        note: option.supportsDraftUpscale
          ? "480p drafts → 1080p"
          : `${option.directorResolution} reference-to-video`,
        url: buildFalModelUrl(option.endpointId),
      }
    }
    default:
      return null
  }
}
