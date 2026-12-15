import type { VideoModelId } from "@/lib/pipeline/constants"

/**
 * Normalizes a canonical video prompt's reference tags. `@Image N` / `@ImageN`
 * indices are clamped so they never exceed the number of attached images.
 * `@Audio` tags are removed: the agent never writes them, and the studio
 * binds each voice itself in a `VOICE REFERENCES` section, so a stray tag
 * could only point at the wrong character's voice (or at a file fal does not have).
 *
 * @param prompt - Raw prompt text authored by the studio agent.
 * @param availableImages - Total count of bound reference images (`@Image 1..N`).
 * @returns Prompt with clamped `@ImageN` tags and no `@Audio` tags.
 */
export function normalizeSeedanceReferences(
  prompt: string,
  availableImages: number
): string {
  return prompt
    .replace(/@Image\s*(\d+)/gi, (_match, rawIndex: string) => {
      const parsed = Number.parseInt(rawIndex, 10)
      if (!Number.isFinite(parsed) || parsed <= 1) {
        return "@Image1"
      }
      return `@Image${Math.min(parsed, Math.max(1, availableImages))}`
    })
    .replace(/ ?@Audio\s*\d+/gi, "")
}

/** Options for adapting a canonical `@ImageN` / `@AudioN` prompt to a target video model. */
export interface FormatVideoPromptOptions {
  /** 1-based `@Image` indices corresponding to character sheets (used when adapting for single-frame I2V models). */
  characterImageIndices?: readonly number[]
  /** 1-based `@Image` index mapped to `start_image_url` (`@image_1`) on single-frame I2V models such as Kling 4.5. */
  startImageIndex?: number
  /** Target video model identifier. */
  videoModel: VideoModelId
}

/**
 * Adapts a canonical `@ImageN` / `@AudioN` prompt to the reference syntax
 * expected by `videoModel`:
 *
 * - `seedance-2.5`: keeps `@ImageN` and `@AudioN` unchanged.
 * - `happy-wan`: converts `@ImageN` → `Image N` and `@AudioN` → `Audio N`
 *   (matching `alibaba/happy-wan/reference-to-video`).
 * - `kling-4.5`: maps the start-frame index (`startImageIndex`, default `1`) to
 *   `@image_1`, replaces unattached multi-reference `@ImageN` tags with plain
 *   English role handles so no dangling tags reach `kling/v4.5-preview/image-to-video`,
 *   and strips any `@AudioN` tags.
 */
export function formatPromptForVideoModel(
  prompt: string,
  options: FormatVideoPromptOptions
): string {
  const { characterImageIndices = [], startImageIndex = 1, videoModel } = options

  if (videoModel === "seedance-2.5") {
    return prompt
  }

  if (videoModel === "happy-wan") {
    return prompt
      .replace(/@Image\s*(\d+)/gi, "Image $1")
      .replace(/@Audio\s*(\d+)/gi, "Audio $1")
  }

  // Kling 4.5 image-to-video: `@image_1` is `start_image_url`; no other `@ImageN` or `@AudioN` inputs exist.
  const characterSlotByImageIndex = new Map<number, number>(
    characterImageIndices.map((imageIndex, idx) => [imageIndex, idx + 1])
  )

  return prompt
    .replace(/@Image\s*(\d+)/gi, (_match, rawIndex: string) => {
      const parsed = Number.parseInt(rawIndex, 10)
      if (parsed === startImageIndex) {
        return "@image_1"
      }
      const characterSlot = characterSlotByImageIndex.get(parsed)
      if (characterSlot !== undefined) {
        return characterImageIndices.length > 1
          ? `subject ${characterSlot}`
          : "the subject"
      }
      return "the scene"
    })
    .replace(/ ?@Audio\s*\d+/gi, "")
}
