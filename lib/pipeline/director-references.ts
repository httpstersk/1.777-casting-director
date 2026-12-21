import { padTwoDigits } from "@/lib/utils"

import {
  DIRECTOR_VIDEO_BUDGET_SECONDS,
  VIDEO_SHEET_DURATION_SECONDS,
} from "./constants"
import { uploadMediaToFalStorage } from "./fal-storage"
import { getActiveMediaProvider } from "./providers/context"
import { uploadProviderMedia } from "./providers/media"
import { assertAllowedRemoteMediaUrl } from "./media-security"
import { resolveMediaToDataUri } from "./media-storage"
import type { DirectorCastRef, DirectorFrameRef } from "./types"
import {
  readStoredVideoDuration,
  readStoredVoiceDuration,
  readTrimmedVideoBytes,
  readVoiceDataUri,
} from "./voice-audio"
import { allocateVoiceSeconds } from "./voice-budget"
import type { VideoSheetBinding, VoiceBinding } from "./voice-binding"

/** Options for {@link resolveDirectorReferences}. */
export interface ResolveDirectorReferencesOptions {
  /** Optional abort signal to cancel video sheet trimming or fal storage uploads. */
  abortSignal?: AbortSignal
  /** Selected characters' sheets (16:9 Three-Panel Body Composites), each with its optional voice and video sheet. */
  characterSheets: readonly Pick<
    DirectorCastRef,
    | "label"
    | "sheetImageUrl"
    | "signatureNotes"
    | "variantNumber"
    | "videoSheetUrl"
    | "voiceAccent"
    | "voiceAudioUrl"
  >[]
  /** Selected Step 09 stills, referenced after the character sheets. */
  frames: readonly Pick<DirectorFrameRef, "imageUrl">[]
  /** Combined seconds allowed across all attached character video sheets (model ceiling). */
  maxCombinedVideoSeconds?: number
  /**
   * Skip uploading local MP4 video sheets to fal CDN storage (used by chat,
   * shot-list planning, prompts-only runs, and models without `video_urls`).
   */
  skipVideoUpload?: boolean
  /**
   * Skip decoding and base64-encoding voice MP3 files when the caller only
   * needs voice labels and accent overrides (e.g. Director Chat).
   */
  skipVoiceDataUri?: boolean
}

/** A character's voice, ready to send beside their sheet. */
export interface DirectorVoiceReference extends VoiceBinding {
  /** MP3 data URI, already cut to this voice's share of the audio budget. */
  audioDataUri: string
}

/** A character's video sheet, ready to send as `@VideoN` beside their image sheet. */
export interface DirectorVideoSheetReference extends VideoSheetBinding {
  /** Remote fal CDN URL (or local `/generated/...` path when `skipVideoUpload` is true). */
  videoUrl: string
}

/** Everything a Director request attaches to the video model, resolved to data URIs / URLs. */
export interface DirectorReferenceSet {
  /** Resolved data URIs for the selected stills (`@Image N+1..`), in order. */
  frameDataUris: string[]
  /** `@Image 1..N` in order: character sheets, then selected stills. */
  orderedReferenceImages: string[]
  /** Resolved data URIs for the character sheets (`@Image 1..N`), in order. */
  sheetDataUris: string[]
  /** Optional character video sheets in `@Video` order, each tied to its image sheet. */
  videoSheets?: DirectorVideoSheetReference[]
  /** Voices in `@Audio` order, each tied to the sheet it speaks for. */
  voices: DirectorVoiceReference[]
}

/**
 * Resolves each voiced character's audio and fits all of them into the
 * combined audio budget: short voices stay whole and longer ones share the
 * remaining seconds.
 */
async function resolveDirectorVoices(
  characterSheets: ResolveDirectorReferencesOptions["characterSheets"],
  skipVoiceDataUri = false
): Promise<DirectorVoiceReference[]> {
  const voiced = characterSheets.flatMap((sheet, index) =>
    sheet.voiceAudioUrl
      ? [
          {
            audioUrl: sheet.voiceAudioUrl,
            imageNumber: index + 1,
            label: sheet.label,
            voiceAccent: sheet.voiceAccent?.trim() || undefined,
          },
        ]
      : []
  )
  if (voiced.length === 0) return []

  if (skipVoiceDataUri) {
    return voiced.map((voice, index) => ({
      audioDataUri: "",
      audioNumber: index + 1,
      imageNumber: voice.imageNumber,
      label: voice.label,
      ...(voice.voiceAccent ? { voiceAccent: voice.voiceAccent } : {}),
    }))
  }

  const durations = await Promise.all(
    voiced.map((voice) => readStoredVoiceDuration(voice.audioUrl))
  )
  const seconds = allocateVoiceSeconds(durations)

  return Promise.all(
    voiced.map(async (voice, index) => ({
      audioDataUri: await readVoiceDataUri(
        voice.audioUrl,
        seconds[index],
        durations[index]
      ),
      audioNumber: index + 1,
      imageNumber: voice.imageNumber,
      label: voice.label,
      ...(voice.voiceAccent ? { voiceAccent: voice.voiceAccent } : {}),
    }))
  )
}

/**
 * Resolves opted-in character video sheets (`@Video1..N`), fitting them into the
 * video model's combined duration budget and uploading local MP4s to fal CDN
 * storage when actually rendering video.
 */
async function resolveDirectorVideoSheets(options: {
  abortSignal?: AbortSignal
  characterSheets: ResolveDirectorReferencesOptions["characterSheets"]
  maxCombinedVideoSeconds?: number
  skipVideoUpload?: boolean
  /**
   * Skip decoding and base64-encoding voice MP3 files when the caller only
   * needs voice labels and accent overrides (e.g. Director Chat).
   */
  skipVoiceDataUri?: boolean
}): Promise<DirectorVideoSheetReference[]> {
  const {
    abortSignal,
    characterSheets,
    maxCombinedVideoSeconds = DIRECTOR_VIDEO_BUDGET_SECONDS,
    skipVideoUpload = false,
  } = options

  const attached = characterSheets.flatMap((sheet, index) =>
    sheet.videoSheetUrl
      ? [
          {
            imageNumber: index + 1,
            label: sheet.label,
            signatureNotes: sheet.signatureNotes,
            videoSheetUrl: sheet.videoSheetUrl,
          },
        ]
      : []
  )
  if (attached.length === 0) return []

  if (skipVideoUpload) {
    return attached.map((entry, index) => ({
      imageNumber: entry.imageNumber,
      label: entry.label,
      ...(entry.signatureNotes ? { signatureNotes: entry.signatureNotes } : {}),
      videoNumber: index + 1,
      videoUrl: entry.videoSheetUrl,
    }))
  }

  const budgetSeconds =
    maxCombinedVideoSeconds > 0
      ? maxCombinedVideoSeconds
      : DIRECTOR_VIDEO_BUDGET_SECONDS

  const durations = await Promise.all(
    attached.map((entry) =>
      entry.videoSheetUrl.startsWith("https://")
        ? Promise.resolve(VIDEO_SHEET_DURATION_SECONDS)
        : readStoredVideoDuration(entry.videoSheetUrl)
    )
  )
  const allocatedSeconds = allocateVoiceSeconds(durations, budgetSeconds)

  return Promise.all(
    attached.map(async (entry, index) => {
      if (entry.videoSheetUrl.startsWith("https://")) {
        assertAllowedRemoteMediaUrl(entry.videoSheetUrl)
        return {
          imageNumber: entry.imageNumber,
          label: entry.label,
          ...(entry.signatureNotes
            ? { signatureNotes: entry.signatureNotes }
            : {}),
          videoNumber: index + 1,
          videoUrl: entry.videoSheetUrl,
        }
      }

      const bytes = await readTrimmedVideoBytes(
        entry.videoSheetUrl,
        allocatedSeconds[index],
        abortSignal,
        durations[index]
      )
      const uploadOptions = {
        abortSignal,
        bytes,
        contentType: "video/mp4",
        fileName: `video-sheet-${padTwoDigits(index + 1)}.mp4`,
      }
      const provider = getActiveMediaProvider()
      const videoUrl =
        provider === "fal"
          ? await uploadMediaToFalStorage(uploadOptions)
          : await uploadProviderMedia({ ...uploadOptions, provider })

      return {
        imageNumber: entry.imageNumber,
        label: entry.label,
        ...(entry.signatureNotes
          ? { signatureNotes: entry.signatureNotes }
          : {}),
        videoNumber: index + 1,
        videoUrl,
      }
    })
  )
}

/**
 * Resolves a Director request's character sheets, voices, optional video sheets,
 * and selected stills to data URIs / allowlisted URLs in the `@Image` / `@Audio`
 * / `@Video` order that the Epic Director agent, chat, and `generateDirectorClip` expect.
 *
 * @param options - Character sheets with optional voices/video sheets, and selected stills.
 * @returns The resolved reference set.
 */
export async function resolveDirectorReferences(
  options: ResolveDirectorReferencesOptions
): Promise<DirectorReferenceSet> {
  const {
    abortSignal,
    characterSheets,
    frames,
    maxCombinedVideoSeconds,
    skipVideoUpload,
    skipVoiceDataUri,
  } = options

  const [sheetDataUris, frameDataUris, voices, videoSheets] = await Promise.all(
    [
      Promise.all(
        characterSheets.map((sheet) =>
          resolveMediaToDataUri(sheet.sheetImageUrl)
        )
      ),
      Promise.all(frames.map((frame) => resolveMediaToDataUri(frame.imageUrl))),
      resolveDirectorVoices(characterSheets, skipVoiceDataUri),
      resolveDirectorVideoSheets({
        abortSignal,
        characterSheets,
        maxCombinedVideoSeconds,
        skipVideoUpload,
      }),
    ]
  )

  return {
    frameDataUris,
    orderedReferenceImages: [...sheetDataUris, ...frameDataUris],
    sheetDataUris,
    videoSheets,
    voices,
  }
}
