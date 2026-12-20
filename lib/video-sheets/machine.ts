import type {
  CharacterVideoSheet,
  CharacterVoiceAudition,
  VoiceDesignOption,
} from "@/lib/pipeline/types"
import {
  isAssetUpscaleReady,
  isAssetUpscaling,
  markUpscaleError,
  markUpscaleGenerating,
  markUpscaleReady,
  type UpscalableDraftAsset,
} from "@/lib/runs/asset-machine"
import { isRunInFlight, restoreRunOutcome } from "@/lib/runs/run-machine"

/**
 * Pure state-machine selectors and recovery helpers for Step 04 · Video Sheets
 * and its Seed Audio 1.5 voice auditions.
 */

/** True when a character's video sheet finished rendering and holds a playable MP4 URL. */
export function isVideoSheetReady(
  sheet: CharacterVideoSheet | null | undefined
): sheet is CharacterVideoSheet & { videoUrl: string } {
  return sheet?.status === "done" && Boolean(sheet.videoUrl)
}

/** True while a character's video sheet is directing, rendering, or upscaling to 1080p. */
export function isVideoSheetBusy(
  sheet: CharacterVideoSheet | null | undefined
): boolean {
  return isRunInFlight(sheet) || isAssetUpscaling(asUpscalable(sheet))
}

/** True when a ready video sheet was built from an older image sheet, a different voice, or a different voice accent. */
export function isVideoSheetStale(
  sheet: CharacterVideoSheet | null | undefined,
  currentSheetImageUrl: string | undefined,
  currentVoiceAudioUrl: string | undefined,
  currentVoiceAccent?: string
): boolean {
  if (!isVideoSheetReady(sheet)) return false
  const sheetChanged =
    Boolean(sheet.sourceSheetImageUrl) &&
    Boolean(currentSheetImageUrl) &&
    sheet.sourceSheetImageUrl !== currentSheetImageUrl
  const voiceChanged =
    Boolean(sheet.sourceVoiceAudioUrl) &&
    Boolean(currentVoiceAudioUrl) &&
    sheet.sourceVoiceAudioUrl !== currentVoiceAudioUrl
  const accentChanged =
    currentVoiceAccent !== undefined &&
    (sheet.sourceVoiceAccent?.trim() ?? "") !== currentVoiceAccent.trim()
  return sheetChanged || voiceChanged || accentChanged
}

/** True when a character has current inputs and needs a non-busy video sheet generated or updated. */
export function needsVideoSheetGeneration(options: {
  sheet: CharacterVideoSheet | null | undefined
  sheetImageUrl: string | undefined
  voiceAccent?: string
  voiceAudioUrl: string | undefined
}): boolean {
  const { sheet, sheetImageUrl, voiceAccent, voiceAudioUrl } = options
  if (!sheetImageUrl || !voiceAudioUrl || isVideoSheetBusy(sheet)) return false
  return (
    !isVideoSheetReady(sheet) ||
    isVideoSheetStale(sheet, sheetImageUrl, voiceAudioUrl, voiceAccent)
  )
}

/** Returns the best playable URL for a character video sheet (1080p upscale when ready, else base clip). */
export function getVideoSheetPlaybackUrl(
  sheet: CharacterVideoSheet | null | undefined
): string | undefined {
  if (!sheet) return undefined
  return isAssetUpscaleReady(asUpscalable(sheet))
    ? sheet.upscaledVideoUrl
    : sheet.videoUrl
}

/** True when a finished 480p draft video sheet can be completed at 1080p. */
export function canUpscaleVideoSheet(
  sheet: CharacterVideoSheet | null | undefined
): sheet is CharacterVideoSheet & { draftId: string; draftModelId: string } {
  return (
    isVideoSheetReady(sheet) &&
    Boolean(sheet.draftId && sheet.draftModelId) &&
    !isAssetUpscaling(asUpscalable(sheet)) &&
    !isAssetUpscaleReady(asUpscalable(sheet))
  )
}

/** True while a video sheet's 1080p completion is in flight. */
export function isVideoSheetUpscaling(
  sheet: CharacterVideoSheet | null | undefined
): boolean {
  return isAssetUpscaling(asUpscalable(sheet))
}

/** True once a video sheet's 1080p completion finished and has a URL. */
export function isVideoSheetUpscaleReady(
  sheet: CharacterVideoSheet | null | undefined
): sheet is CharacterVideoSheet & { upscaledVideoUrl: string } {
  return isAssetUpscaleReady(asUpscalable(sheet))
}

/** True when the last 1080p completion attempt for this video sheet failed. */
export function hasVideoSheetUpscaleError(
  sheet: CharacterVideoSheet | null | undefined
): boolean {
  return sheet?.upscaleStatus === "error"
}

/** Marks a video sheet's 1080p completion as in-flight. */
export function markVideoSheetUpscaleGenerating(
  sheet: CharacterVideoSheet,
  startedAt: number
): CharacterVideoSheet {
  const next = markUpscaleGenerating(asUpscalable(sheet)!, startedAt)
  return {
    ...sheet,
    upscaleError: next.upscaleError,
    upscaleStartedAt: next.upscaleStartedAt,
    upscaleStatus: next.upscaleStatus,
  }
}

/** Marks a video sheet's 1080p completion as ready with its persisted 1080p URL. */
export function markVideoSheetUpscaleReady(
  sheet: CharacterVideoSheet,
  videoUrl: string
): CharacterVideoSheet {
  const next = markUpscaleReady(asUpscalable(sheet)!, videoUrl)
  return {
    ...sheet,
    upscaledVideoUrl: next.upscaledVideoUrl,
    upscaleError: next.upscaleError,
    upscaleStatus: next.upscaleStatus,
  }
}

/** Marks a video sheet's 1080p completion as failed. */
export function markVideoSheetUpscaleError(
  sheet: CharacterVideoSheet,
  message: string
): CharacterVideoSheet {
  const next = markUpscaleError(asUpscalable(sheet)!, message)
  return {
    ...sheet,
    upscaleError: next.upscaleError,
    upscaleStatus: next.upscaleStatus,
  }
}

/** True while a character's voice audition is directing or synthesizing any Seed Audio 1.5 option. */
export function isVoiceAuditionBusy(
  audition: CharacterVoiceAudition | null | undefined
): boolean {
  if (!audition) return false
  return (
    isRunInFlight(audition) ||
    audition.options.some((option) => option.status === "generating")
  )
}

/** Count of audition options that finished synthesizing and hold a playable MP3 URL. */
export function getReadyVoiceOptionsCount(
  audition: CharacterVoiceAudition | null | undefined
): number {
  return (
    audition?.options.filter(
      (option) => option.status === "ready" && Boolean(option.audioUrl)
    ).length ?? 0
  )
}

/** Restores a single voice audition option after page reload or detached run termination. */
function restoreVoiceOption(option: VoiceDesignOption): VoiceDesignOption {
  if (option.status === "ready" && option.audioUrl) {
    return {
      audioUrl: option.audioUrl,
      durationSeconds: Number(option.durationSeconds) || 0,
      optionId: option.optionId,
      personaDescription: option.personaDescription,
      sampleLine: option.sampleLine,
      seedAudioPrompt: option.seedAudioPrompt,
      status: "ready",
      title: option.title,
    }
  }

  return {
    error:
      option.error ??
      (option.status === "generating"
        ? "Voice synthesis interrupted before completion."
        : "Voice synthesis failed."),
    optionId: option.optionId,
    personaDescription: option.personaDescription,
    sampleLine: option.sampleLine,
    seedAudioPrompt: option.seedAudioPrompt,
    status: "error",
    title: option.title,
  }
}

/** Restores a persisted voice audition, turning interrupted in-flight work into retryable errors. */
export function restoreVoiceAudition(
  audition: CharacterVoiceAudition | null | undefined
): CharacterVoiceAudition | null {
  if (!audition) return null

  const options = (audition.options ?? []).map(restoreVoiceOption)
  const outcome = restoreRunOutcome(
    audition,
    options.length > 0,
    "Voice design run was interrupted."
  )

  return {
    characterRead: audition.characterRead,
    directionNote: audition.directionNote,
    error: outcome.error,
    options,
    selectedOptionId: audition.selectedOptionId,
    status: outcome.status,
    ...(audition.voiceAccent ? { voiceAccent: audition.voiceAccent } : {}),
  }
}

/** Restores a persisted character video sheet, turning interrupted renders/upscales into retryable errors. */
export function restoreVideoSheet(
  sheet: CharacterVideoSheet | null | undefined
): CharacterVideoSheet | null {
  if (!sheet) return null

  const hasVideo = Boolean(sheet.videoUrl)
  const upscalePatch: Pick<
    CharacterVideoSheet,
    "upscaledVideoUrl" | "upscaleError" | "upscaleStatus"
  > =
    sheet.upscaleStatus === "ready" && sheet.upscaledVideoUrl
      ? {
          upscaledVideoUrl: sheet.upscaledVideoUrl,
          upscaleStatus: "ready",
        }
      : sheet.upscaleStatus === "generating"
        ? {
            upscaleError: "Upscale interrupted before completion.",
            upscaleStatus: "error",
          }
        : sheet.upscaleStatus === "error"
          ? {
              upscaleError:
                sheet.upscaleError ?? "Video sheet 1080p upscale failed.",
              upscaleStatus: "error",
            }
          : {}

  if (sheet.status === "done" && hasVideo) {
    return {
      ...sheet,
      ...upscalePatch,
      error: undefined,
      message: undefined,
      startedAt: undefined,
      status: "done",
      upscaleStartedAt: undefined,
      useInDirector: sheet.useInDirector ?? true,
    }
  }

  return {
    ...sheet,
    ...upscalePatch,
    error:
      sheet.error ??
      (isRunInFlight(sheet)
        ? "Video sheet generation interrupted before completion."
        : "Video sheet generation failed."),
    message: undefined,
    startedAt: undefined,
    status: "error",
    upscaleStartedAt: undefined,
    useInDirector: sheet.useInDirector ?? true,
  }
}

/** Adapts `CharacterVideoSheet` to `UpscalableDraftAsset` so shared upscale selectors apply without duplicating status checks. */
function asUpscalable(
  sheet: CharacterVideoSheet | null | undefined
): UpscalableDraftAsset | null | undefined {
  if (!sheet) return sheet
  return {
    draftId: sheet.draftId,
    draftModelId: sheet.draftModelId,
    status:
      sheet.status === "done"
        ? "ready"
        : sheet.status === "error"
          ? "error"
          : "generating",
    upscaledVideoUrl: sheet.upscaledVideoUrl,
    upscaleError: sheet.upscaleError,
    upscaleStartedAt: sheet.upscaleStartedAt,
    upscaleStatus: sheet.upscaleStatus,
    videoUrl: sheet.videoUrl,
  }
}
