import { resolveMediaToDataUri } from "./media-storage"
import type { BurstCharacterSheetRef, DirectorFrameRef } from "./types"

/** Options for {@link resolveDirectorReferenceImages}. */
export interface ResolveDirectorReferenceImagesOptions {
  /** Selected characters' generated 16:9 Three-Panel Body Composite sheets. */
  characterSheets: readonly Pick<BurstCharacterSheetRef, "sheetImageUrl">[]
  /** Selected Step 07 stills, referenced after the character sheets. */
  frames: readonly Pick<DirectorFrameRef, "imageUrl">[]
}

/** Resolved reference images for a Director request, in `@Image` order. */
export interface ResolvedDirectorReferenceImages {
  /** `@Image 1..N` in order: character sheets, then selected stills. */
  orderedReferenceImages: string[]
  /** Resolved data URIs for the selected stills (`@Image N+1..`), in order. */
  frameDataUris: string[]
  /** Resolved data URIs for the character sheets (`@Image 1..N`), in order. */
  sheetDataUris: string[]
}

/**
 * Resolves a Director request's character sheets and selected stills to data
 * URIs (or allowlisted remote URLs) and assembles them into the `@Image`
 * order that both the Epic Director agent and `generateDirectorClip` expect.
 *
 * @param options - Character sheets and selected stills.
 * @returns The resolved sheets, stills, and their combined order.
 */
export async function resolveDirectorReferenceImages(
  options: ResolveDirectorReferenceImagesOptions
): Promise<ResolvedDirectorReferenceImages> {
  const { characterSheets, frames } = options

  const [sheetDataUris, frameDataUris] = await Promise.all([
    Promise.all(
      characterSheets.map((sheet) => resolveMediaToDataUri(sheet.sheetImageUrl))
    ),
    Promise.all(frames.map((frame) => resolveMediaToDataUri(frame.imageUrl))),
  ])

  return {
    frameDataUris,
    orderedReferenceImages: [...sheetDataUris, ...frameDataUris],
    sheetDataUris,
  }
}
