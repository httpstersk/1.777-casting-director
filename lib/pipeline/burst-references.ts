import { MAX_SCENE_IMAGES } from "./constants"
import { resolveMediaToDataUri } from "./media-storage"
import type { BurstCharacterSheetRef, BurstPropSheetRef } from "./types"

/**
 * Normalizes primary + optional multi-image scene inputs into a deduplicated,
 * ordered list capped at {@link MAX_SCENE_IMAGES}, always preserving the
 * primary scene image first when not already present in `all`.
 */
export function normalizeSceneInputs(
  primary?: string,
  all?: readonly string[]
): string[] {
  const candidates =
    all && all.length > 0
      ? primary && !all.includes(primary)
        ? [primary, ...all]
        : all
      : primary
        ? [primary]
        : []

  const seen = new Set<string>()
  const unique: string[] = []
  for (const item of candidates) {
    if (!item || seen.has(item)) continue
    seen.add(item)
    unique.push(item)
    if (unique.length >= MAX_SCENE_IMAGES) break
  }
  return unique
}

/** Options for {@link resolveBurstReferenceImages}. */
export interface ResolveBurstReferenceImagesOptions {
  /** Selected characters' generated 16:9 Three-Panel Body Composite sheets. */
  characterSheets: readonly Pick<BurstCharacterSheetRef, "sheetImageUrl">[]
  /** Previz blocking frame, referenced last. */
  previzImage?: string
  /** Optional included prop sheets, referenced after the character sheets. */
  propSheets?: readonly Pick<BurstPropSheetRef, "imageUrl">[]
  /** Optional public path, data URI, or allowlisted remote URL of the primary 16:9 scene visual still. */
  sceneStillDataUri?: string
  /** Optional ordered scene references (1 still or 2–6 mood board refs; index 0 is primary). */
  sceneStillDataUris?: readonly string[]
}

/** Resolved reference images for a burst generation request, in `@Image` order. */
export interface ResolvedBurstReferenceImages {
  /** `@Image 1..N` in order: scene image(s), character sheets, prop sheets, then the previz frame. */
  orderedReferenceImages: string[]
  /** Resolved data URI for the previz blocking frame, when one was given. */
  previzDataUri?: string
  /** Resolved data URIs for the included prop sheets, in order. */
  propDataUris: string[]
  /** Resolved data URI for the primary scene visual still (`@Image 1`), when present. */
  sceneStillDataUri?: string
  /** Resolved data URIs for all scene references (`@Image 1..M`). */
  sceneStillDataUris: string[]
  /** Resolved data URIs for the character sheets (`@Image (M+1)..N`), in order. */
  sheetDataUris: string[]
}

/**
 * Resolves a burst request's scene image(s), character sheets, and prop sheets
 * to data URIs (or allowlisted remote URLs) in a single pass, and assembles
 * them into the `@Image` order the Burst Shooting Director agent and
 * `generateBurstClip` both expect.
 *
 * Shared by `runBurstShootingDirectorAgent` and the `PUT /api/burst-videos`
 * single-clip regeneration handler, which previously duplicated this resolution.
 *
 * @param options - Scene image(s), character sheets, and optional prop sheets.
 * @returns The resolved scene image(s), sheets, props, and their combined order.
 */
export async function resolveBurstReferenceImages(
  options: ResolveBurstReferenceImagesOptions
): Promise<ResolvedBurstReferenceImages> {
  const {
    characterSheets,
    previzImage,
    propSheets = [],
    sceneStillDataUri,
    sceneStillDataUris,
  } = options

  const normalizedSceneRefs = normalizeSceneInputs(
    sceneStillDataUri,
    sceneStillDataUris
  )

  const [resolvedSceneDataUris, sheetDataUris, propDataUris, previzDataUri] =
    await Promise.all([
      Promise.all(
        normalizedSceneRefs.map((ref) => resolveMediaToDataUri(ref))
      ),
      Promise.all(
        characterSheets.map((sheet) =>
          resolveMediaToDataUri(sheet.sheetImageUrl)
        )
      ),
      Promise.all(propSheets.map((prop) => resolveMediaToDataUri(prop.imageUrl))),
      previzImage ? resolveMediaToDataUri(previzImage) : undefined,
    ])

  return {
    orderedReferenceImages: [
      ...resolvedSceneDataUris,
      ...sheetDataUris,
      ...propDataUris,
      ...(previzDataUri ? [previzDataUri] : []),
    ],
    previzDataUri,
    propDataUris,
    sceneStillDataUri: resolvedSceneDataUris[0],
    sceneStillDataUris: resolvedSceneDataUris,
    sheetDataUris,
  }
}
