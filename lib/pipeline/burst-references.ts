import { resolveMediaToDataUri } from "./media-storage"
import type { BurstCharacterSheetRef, BurstPropSheetRef } from "./types"

/** Options for {@link resolveBurstReferenceImages}. */
export interface ResolveBurstReferenceImagesOptions {
  /** Selected characters' generated 16:9 Three-Panel Body Composite sheets. */
  characterSheets: readonly Pick<BurstCharacterSheetRef, "sheetImageUrl">[]
  /** Optional included prop sheets, referenced after the character sheets. */
  propSheets?: readonly Pick<BurstPropSheetRef, "imageUrl">[]
  /** Public path, data URI, or allowlisted remote URL of the 16:9 scene visual still. */
  sceneStillDataUri: string
}

/** Resolved reference images for a burst generation request, in `@Image` order. */
export interface ResolvedBurstReferenceImages {
  /** `@Image 1..N` in order: scene still, then character sheets, then prop sheets. */
  orderedReferenceImages: string[]
  /** Resolved data URIs for the included prop sheets, in order. */
  propDataUris: string[]
  /** Resolved data URI for the scene visual still (`@Image 1`). */
  sceneStillDataUri: string
  /** Resolved data URIs for the character sheets (`@Image 2..N`), in order. */
  sheetDataUris: string[]
}

/**
 * Resolves a burst request's scene still, character sheets, and prop sheets
 * to data URIs (or allowlisted remote URLs) in a single pass, and assembles
 * them into the `@Image` order the Burst Shooting Director agent and
 * `generateBurstClip` both expect.
 *
 * Shared by `runBurstShootingDirectorAgent` and the `PUT /api/burst-videos`
 * single-clip regeneration handler, which previously duplicated this resolution.
 *
 * @param options - Scene still, character sheets, and optional prop sheets.
 * @returns The resolved scene still, sheets, props, and their combined order.
 */
export async function resolveBurstReferenceImages(
  options: ResolveBurstReferenceImagesOptions
): Promise<ResolvedBurstReferenceImages> {
  const { characterSheets, propSheets = [], sceneStillDataUri } = options

  const [resolvedSceneStillDataUri, sheetDataUris, propDataUris] =
    await Promise.all([
      resolveMediaToDataUri(sceneStillDataUri),
      Promise.all(
        characterSheets.map((sheet) =>
          resolveMediaToDataUri(sheet.sheetImageUrl)
        )
      ),
      Promise.all(propSheets.map((prop) => resolveMediaToDataUri(prop.imageUrl))),
    ])

  return {
    orderedReferenceImages: [
      resolvedSceneStillDataUri,
      ...sheetDataUris,
      ...propDataUris,
    ],
    propDataUris,
    sceneStillDataUri: resolvedSceneStillDataUri,
    sheetDataUris,
  }
}
