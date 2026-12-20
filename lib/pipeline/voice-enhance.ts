import {
  MediaCategory,
  VEED_CLEAN_AUDIO_ENDPOINT,
  VEED_CLEAN_AUDIO_POLL_INTERVAL_MS,
  VEED_CLEAN_AUDIO_POLL_TIMEOUT_MS,
  VEED_CLEAN_AUDIO_STRENGTH,
} from "./constants"
import {
  downloadAllowedFalBytes,
  downloadFalUpload,
  runFalQueueJob,
} from "./fal-client"
import { assertCapability } from "./providers/guard"
import { uploadMediaToFalStorage } from "./fal-storage"
import {
  normalizeAndPersistVoiceBytes,
  type PersistedCharacterVoice,
  readStoredVoiceBytes,
  VOICE_ENHANCE_FILTER_CHAIN,
  VoiceUploadError,
} from "./voice-audio"

export { assertFalQueueUrl as assertVeedQueueUrl } from "./fal-client"

/** Options for {@link enhanceCharacterVoice}. */
export interface EnhanceCharacterVoiceOptions {
  /** Optional abort signal to cancel fal upload, polling, download, or ffmpeg polish. */
  abortSignal?: AbortSignal
  /** Local `/generated/...` URL of the uploaded character voice MP3 to enhance. */
  audioUrl: string
  /** 1-based cast slot (`1`–`21`), used for file naming. */
  slot: number
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/** Request payload sent to `veed/clean-audio` on fal.ai. */
export interface VeedCleanAudioPayload {
  audio_url: string
  output_format: "wav"
  strength: number
  target_lufs: null
}

interface FalVeedCleanAudioResultPayload {
  audio?: {
    url?: string
  }
}

/**
 * Builds the `veed/clean-audio` request payload: lossless 48 kHz mono WAV output
 * with VEED's validated suppression strength and loudness normalization disabled
 * (`target_lufs: null`) so the downstream local ffmpeg EQ/dynamics pass normalizes once.
 */
export function buildVeedCleanAudioPayload(
  audioUrl: string
): VeedCleanAudioPayload {
  return {
    audio_url: audioUrl,
    output_format: "wav",
    strength: VEED_CLEAN_AUDIO_STRENGTH,
    target_lufs: null,
  }
}

/**
 * Enhances an uploaded character voice via a two-stage hybrid pipeline:
 *
 * 1. Uploads the local mono MP3 to fal CDN and runs `veed/clean-audio`
 *    (48 kHz lossless WAV, `target_lufs: null`) to strip background noise and room echo.
 * 2. Applies {@link VOICE_ENHANCE_FILTER_CHAIN} via local `ffmpeg-static` to clear
 *    muffled tone, lift vocal presence, smooth dynamics, and normalize to `-16 LUFS`,
 *    then persists the result as a mono 44.1 kHz MP3 under `01-uploads/`.
 */
export async function enhanceCharacterVoice(
  options: EnhanceCharacterVoiceOptions
): Promise<PersistedCharacterVoice> {
  assertCapability("voiceCleanup", "Voice cleanup")
  const { abortSignal, audioUrl, slot, threadId } = options

  let sourceBytes: Uint8Array
  try {
    sourceBytes = await readStoredVoiceBytes(audioUrl)
  } catch (error) {
    if (error instanceof VoiceUploadError) throw error
    throw new VoiceUploadError(
      "Could not find the uploaded voice file to enhance. Re-upload and try again."
    )
  }

  const slotTag = String(slot).padStart(2, "0")
  const remoteSourceUrl = await uploadMediaToFalStorage({
    abortSignal,
    bytes: sourceBytes,
    contentType: "audio/mpeg",
    fileName: `voice-${slotTag}.mp3`,
  })

  const payload = buildVeedCleanAudioPayload(remoteSourceUrl)
  const result = await runFalQueueJob<FalVeedCleanAudioResultPayload>({
    abortSignal,
    endpoint: VEED_CLEAN_AUDIO_ENDPOINT,
    failureMessage: "VEED Clean Audio enhancement failed.",
    label: "VEED Clean Audio enhancement",
    payload,
    pollIntervalMs: VEED_CLEAN_AUDIO_POLL_INTERVAL_MS,
    timeoutMs: VEED_CLEAN_AUDIO_POLL_TIMEOUT_MS,
  })
  const cleanedAudioUrl = result.audio?.url
  if (!cleanedAudioUrl) {
    throw new Error("VEED Clean Audio returned no audio file.")
  }

  const cleanedWavBytes = await downloadAllowedFalBytes({
    abortSignal,
    downloader: downloadFalUpload,
    url: cleanedAudioUrl,
  })

  return normalizeAndPersistVoiceBytes({
    abortSignal,
    audioFilter: VOICE_ENHANCE_FILTER_CHAIN,
    bytes: cleanedWavBytes,
    category: MediaCategory.Uploads,
    requestPayload: {
      ...payload,
      audioFilter: VOICE_ENHANCE_FILTER_CHAIN,
      model: VEED_CLEAN_AUDIO_ENDPOINT,
    },
    prefix: `voice-${slotTag}-enhanced`,
    threadId,
  })
}
