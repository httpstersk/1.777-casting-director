import type { CanvasStepId } from "@/lib/atoms"
import {
  BURST_VIDEO_FALLBACK_MODEL_IDS,
  DIRECTOR_VIDEO_MODEL_IDS,
  type ImageModelId,
  PREVIZ_MODEL_ENDPOINT,
  resolveImageModelOption,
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
  imageModel: ImageModelId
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
    case "previz":
      return {
        endpointId: PREVIZ_MODEL_ENDPOINT,
        label: "Hunyuan3D v3",
        note: "Optional 3D meshes",
        url: buildFalModelUrl(PREVIZ_MODEL_ENDPOINT),
      }
    case "bursts": {
      const endpointId = BURST_VIDEO_FALLBACK_MODEL_IDS[0]
      return {
        endpointId,
        label: "Seedance 2.5",
        note: "5s multi-cam bursts",
        url: buildFalModelUrl(endpointId),
      }
    }
    case "director": {
      const endpointId = DIRECTOR_VIDEO_MODEL_IDS[0]
      return {
        endpointId,
        label: "Seedance 2.5",
        note: "480p drafts → 1080p",
        url: buildFalModelUrl(endpointId),
      }
    }
    default:
      return null
  }
}
