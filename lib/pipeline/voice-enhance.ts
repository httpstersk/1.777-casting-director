import {
  MAX_UPLOAD_BYTES,
  MediaCategory,
  VEED_CLEAN_AUDIO_ENDPOINT,
  VEED_CLEAN_AUDIO_POLL_INTERVAL_MS,
  VEED_CLEAN_AUDIO_POLL_TIMEOUT_MS,
  VEED_CLEAN_AUDIO_STRENGTH,
} from "./constants"
import { getFalApiKey, readFalQueueErrorMessage } from "./fal-client"
import { assertCapability } from "./providers/guard"
import { uploadMediaToFalStorage } from "./fal-storage"
import { assertAllowedRemoteMediaUrl } from "./media-security"
import {
  normalizeAndPersistVoiceBytes,
  type PersistedCharacterVoice,
  readStoredVoiceBytes,
  VOICE_ENHANCE_FILTER_CHAIN,
  VoiceUploadError,
} from "./voice-audio"

const FAL_QUEUE_ORIGIN = "https://queue.fal.run"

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

interface FalQueueSubmitPayload {
  response_url?: string
  status_url?: string
}

interface FalQueueStatusPayload {
  error?: string
  status?: string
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

/** Rejects any queue URL outside `https://queue.fal.run` so the API key never leaves fal's queue host. */
export function assertVeedQueueUrl(
  url: string | undefined,
  label: string
): string {
  if (!url || new URL(url).origin !== FAL_QUEUE_ORIGIN) {
    throw new Error(`fal.ai returned an unexpected ${label}.`)
  }
  return url
}

/** Resolves after `ms`, or rejects immediately if `signal` aborts. */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason)
      return
    }
    function onAbort() {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

async function waitForQueueCompletion(options: {
  abortSignal?: AbortSignal
  headers: Record<string, string>
  statusUrl: string
}): Promise<void> {
  const { abortSignal, headers, statusUrl } = options
  const deadline = Date.now() + VEED_CLEAN_AUDIO_POLL_TIMEOUT_MS

  for (;;) {
    const response = await fetch(statusUrl, { headers, signal: abortSignal })
    if (!response.ok) {
      throw new Error(await readFalQueueErrorMessage(response))
    }

    const status = (await response.json()) as FalQueueStatusPayload
    if (status.status === "COMPLETED") {
      if (status.error) throw new Error(status.error)
      return
    }
    if (status.status === "FAILED") {
      throw new Error(status.error || "VEED Clean Audio enhancement failed.")
    }
    if (Date.now() >= deadline) {
      throw new Error("Timed out waiting for VEED Clean Audio enhancement.")
    }
    await sleep(VEED_CLEAN_AUDIO_POLL_INTERVAL_MS, abortSignal)
  }
}

async function downloadCleanedAudioBytes(
  url: string,
  abortSignal?: AbortSignal
): Promise<Uint8Array> {
  assertAllowedRemoteMediaUrl(url)
  const response = await fetch(url, { signal: abortSignal })
  if (!response.ok) {
    throw new Error(
      `Could not download enhanced voice audio (${response.status}).`
    )
  }
  const declared = Number(response.headers.get("content-length"))
  if (declared > MAX_UPLOAD_BYTES) {
    throw new Error("Enhanced voice audio exceeds the size limit.")
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new Error("Enhanced voice audio exceeds the size limit.")
  }
  return bytes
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
  const authorization = { Authorization: `Key ${getFalApiKey()}` }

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

  const submitResponse = await fetch(
    `${FAL_QUEUE_ORIGIN}/${VEED_CLEAN_AUDIO_ENDPOINT}`,
    {
      body: JSON.stringify(payload),
      headers: { ...authorization, "Content-Type": "application/json" },
      method: "POST",
      signal: abortSignal,
    }
  )
  if (!submitResponse.ok) {
    throw new Error(await readFalQueueErrorMessage(submitResponse))
  }

  const submitted = (await submitResponse.json()) as FalQueueSubmitPayload
  const statusUrl = assertVeedQueueUrl(submitted.status_url, "status URL")
  const responseUrl = assertVeedQueueUrl(submitted.response_url, "result URL")

  await waitForQueueCompletion({
    abortSignal,
    headers: authorization,
    statusUrl,
  })

  const resultResponse = await fetch(responseUrl, {
    headers: authorization,
    signal: abortSignal,
  })
  if (!resultResponse.ok) {
    throw new Error(await readFalQueueErrorMessage(resultResponse))
  }

  const result = (await resultResponse.json()) as FalVeedCleanAudioResultPayload
  const cleanedAudioUrl = result.audio?.url
  if (!cleanedAudioUrl) {
    throw new Error("VEED Clean Audio returned no audio file.")
  }

  const cleanedWavBytes = await downloadCleanedAudioBytes(
    cleanedAudioUrl,
    abortSignal
  )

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
