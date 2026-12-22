import {
  MediaCategory,
  SEED_AUDIO_ENDPOINT,
  SEED_AUDIO_POLL_INTERVAL_MS,
  SEED_AUDIO_POLL_TIMEOUT_MS,
} from "./constants"
import {
  downloadAllowedFalBytes,
  downloadFalUpload,
  runFalQueueJob,
} from "./fal-client"
import { getActiveMediaProvider } from "./providers/context"
import { generateProviderAudio } from "./providers/media"
import type { VoiceOptionId } from "./types"
import {
  normalizeAndPersistVoiceBytes,
  type PersistedCharacterVoice,
} from "./voice-audio"

/** Options for {@link synthesizeSeedAudioVoice}. */
export interface SynthesizeSeedAudioVoiceOptions {
  /** Optional abort signal to cancel queue polling and audio download. */
  abortSignal?: AbortSignal
  /** Voice audition slot letter (`A`, `B`, or `C`), used for file naming. */
  optionId: VoiceOptionId
  /** Complete person-behind-the-voice prompt dispatched to Seed Audio 1.5. */
  prompt: string
  /** 1-based cast slot (`1`–`21`), used for file naming. */
  slot: number
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

interface FalSeedAudioResultPayload {
  audio?: {
    duration?: number | null
    url?: string
  }
}

/**
 * Generates one character voice audition clip through fal.ai's Seed Audio 1.5
 * (`bytedance/seed-audio-1.5/text-to-audio`) endpoint, normalizes it to a
 * mono 44.1kHz MP3, and persists it under the thread's `08-video-sheets/` folder.
 *
 * Intentionally omits `speed`, `pitch`, and `volume` overrides so the
 * person-behind-the-voice prompt drives the performance naturally.
 */
export async function synthesizeSeedAudioVoice(
  options: SynthesizeSeedAudioVoiceOptions
): Promise<PersistedCharacterVoice> {
  const { abortSignal, optionId, prompt, slot, threadId } = options

  const payload = {
    output_format: "mp3",
    prompt: prompt.trim(),
    sample_rate: 44100,
  }

  const provider = getActiveMediaProvider()
  if (provider !== "fal") {
    const generated = await generateProviderAudio({
      abortSignal,
      provider,
      request: {
        outputFormat: "mp3",
        prompt: prompt.trim(),
        sampleRate: 44100,
      },
      timeoutMs: SEED_AUDIO_POLL_TIMEOUT_MS,
    })
    return normalizeAndPersistVoiceBytes({
      abortSignal,
      bytes: generated.bytes,
      category: MediaCategory.VideoSheets,
      prefix: `voice-opt-${String(slot).padStart(2, "0")}-${optionId.toLowerCase()}`,
      requestPayload: generated.requestPayload,
      threadId,
    })
  }

  const result = await runFalQueueJob<FalSeedAudioResultPayload>({
    abortSignal,
    endpoint: SEED_AUDIO_ENDPOINT,
    failureMessage: "Seed Audio 1.5 synthesis failed.",
    label: "Seed Audio 1.5 synthesis",
    payload,
    pollIntervalMs: SEED_AUDIO_POLL_INTERVAL_MS,
    timeoutMs: SEED_AUDIO_POLL_TIMEOUT_MS,
  })
  const remoteAudioUrl = result.audio?.url
  if (!remoteAudioUrl) {
    throw new Error("Seed Audio 1.5 returned no audio file.")
  }

  const bytes = await downloadAllowedFalBytes({
    abortSignal,
    downloader: downloadFalUpload,
    url: remoteAudioUrl,
  })
  return normalizeAndPersistVoiceBytes({
    abortSignal,
    bytes,
    category: MediaCategory.VideoSheets,
    requestPayload: {
      ...payload,
      model: SEED_AUDIO_ENDPOINT,
    },
    prefix: `voice-opt-${String(slot).padStart(2, "0")}-${optionId.toLowerCase()}`,
    threadId,
  })
}
