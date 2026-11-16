import { resolveMediaToDataUri } from "./media-storage"
import type { DirectorCastRef, DirectorFrameRef } from "./types"
import { readStoredVoiceDuration, readVoiceDataUri } from "./voice-audio"
import { allocateVoiceSeconds } from "./voice-budget"
import type { VoiceBinding } from "./voice-binding"

/** Options for {@link resolveDirectorReferences}. */
export interface ResolveDirectorReferencesOptions {
  /** Selected characters' sheets (16:9 Three-Panel Body Composites), each with its voice when one is set. */
  characterSheets: readonly Pick<
    DirectorCastRef,
    "label" | "sheetImageUrl" | "variantNumber" | "voiceAudioUrl"
  >[]
  /** Selected Step 08 stills, referenced after the character sheets. */
  frames: readonly Pick<DirectorFrameRef, "imageUrl">[]
}

/** A character's voice, ready to send beside their sheet. */
export interface DirectorVoiceReference extends VoiceBinding {
  /** MP3 data URI, already cut to this voice's share of the audio budget. */
  audioDataUri: string
}

/** Everything a Director request attaches to Seedance, resolved to data URIs. */
export interface DirectorReferenceSet {
  /** Resolved data URIs for the selected stills (`@Image N+1..`), in order. */
  frameDataUris: string[]
  /** `@Image 1..N` in order: character sheets, then selected stills. */
  orderedReferenceImages: string[]
  /** Resolved data URIs for the character sheets (`@Image 1..N`), in order. */
  sheetDataUris: string[]
  /** Voices in `@Audio` order, each tied to the sheet it speaks for. */
  voices: DirectorVoiceReference[]
}

/**
 * Resolves each voiced character's audio and fits all of them into the
 * combined audio budget: short voices stay whole and longer ones share the
 * remaining seconds.
 */
async function resolveDirectorVoices(
  characterSheets: ResolveDirectorReferencesOptions["characterSheets"]
): Promise<DirectorVoiceReference[]> {
  const voiced = characterSheets.flatMap((sheet, index) =>
    sheet.voiceAudioUrl
      ? [
          {
            audioUrl: sheet.voiceAudioUrl,
            imageNumber: index + 1,
            label: sheet.label,
          },
        ]
      : []
  )
  if (voiced.length === 0) return []

  const durations = await Promise.all(
    voiced.map((voice) => readStoredVoiceDuration(voice.audioUrl))
  )
  const seconds = allocateVoiceSeconds(durations)

  return Promise.all(
    voiced.map(async (voice, index) => ({
      audioDataUri: await readVoiceDataUri(voice.audioUrl, seconds[index]),
      audioNumber: index + 1,
      imageNumber: voice.imageNumber,
      label: voice.label,
    }))
  )
}

/**
 * Resolves a Director request's character sheets, voices, and selected stills
 * to data URIs (or allowlisted remote URLs) in the `@Image` / `@Audio` order
 * that the Epic Director agent, chat, and `generateDirectorClip` all expect.
 *
 * @param options - Character sheets with their voices, and selected stills.
 * @returns The resolved reference set.
 */
export async function resolveDirectorReferences(
  options: ResolveDirectorReferencesOptions
): Promise<DirectorReferenceSet> {
  const { characterSheets, frames } = options

  const [sheetDataUris, frameDataUris, voices] = await Promise.all([
    Promise.all(
      characterSheets.map((sheet) => resolveMediaToDataUri(sheet.sheetImageUrl))
    ),
    Promise.all(frames.map((frame) => resolveMediaToDataUri(frame.imageUrl))),
    resolveDirectorVoices(characterSheets),
  ])

  return {
    frameDataUris,
    orderedReferenceImages: [...sheetDataUris, ...frameDataUris],
    sheetDataUris,
    voices,
  }
}
