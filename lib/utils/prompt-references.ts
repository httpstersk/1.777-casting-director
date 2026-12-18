import {
  resolveVideoModelOption,
  type VideoModelId,
} from "@/lib/pipeline/video-models"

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
    .replace(/ ?@Video\s*\d+/gi, "")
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
 * declared by `videoModel`'s {@link VideoModelOption.promptSyntax}:
 *
 * - `"at-tags"` (`seedance-2.5`, `muse-video-2`): keeps `@ImageN` and `@AudioN` unchanged.
 * - `"plain-words"` (`happy-wan`): converts `@ImageN` → `Image N` and `@AudioN` → `Audio N`.
 * - `"start-frame-only"` (`kling-4.5`): maps the start-frame index (`startImageIndex`, default `1`)
 *   to `@image_1`, replaces unattached multi-reference `@ImageN` tags with plain English role
 *   handles so no dangling tags reach the endpoint, and strips any `@AudioN` tags.
 */
export function formatPromptForVideoModel(
  prompt: string,
  options: FormatVideoPromptOptions
): string {
  const { characterImageIndices = [], startImageIndex = 1, videoModel } = options
  const { promptSyntax } = resolveVideoModelOption(videoModel)

  switch (promptSyntax) {
    case "at-tags":
      return prompt
    case "plain-words":
      return prompt
        .replace(/@Image\s*(\d+)/gi, "Image $1")
        .replace(/@Audio\s*(\d+)/gi, "Audio $1")
        .replace(/@Video\s*(\d+)/gi, "Video $1")
    case "start-frame-only": {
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
        .replace(/ ?@Video\s*\d+/gi, "")
    }
  }
}
