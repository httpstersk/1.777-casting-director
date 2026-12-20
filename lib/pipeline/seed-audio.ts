import {
  MAX_UPLOAD_BYTES,
  MediaCategory,
  SEED_AUDIO_ENDPOINT,
  SEED_AUDIO_POLL_INTERVAL_MS,
  SEED_AUDIO_POLL_TIMEOUT_MS,
} from "./constants"
import { getFalApiKey, readFalQueueErrorMessage } from "./fal-client"
import { getActiveMediaProvider } from "./providers/context"
import { generateProviderAudio } from "./providers/media"
import { assertAllowedRemoteMediaUrl } from "./media-security"
import type { VoiceOptionId } from "./types"
import {
  normalizeAndPersistVoiceBytes,
  type PersistedCharacterVoice,
} from "./voice-audio"

const FAL_QUEUE_ORIGIN = "https://queue.fal.run"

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

interface FalQueueSubmitPayload {
  response_url?: string
  status_url?: string
}

interface FalQueueStatusPayload {
  error?: string
  status?: string
}

interface FalSeedAudioResultPayload {
  audio?: {
    duration?: number | null
    url?: string
  }
}

/** Rejects any queue URL outside `https://queue.fal.run` so the API key never leaves fal's queue host. */
function assertFalQueueUrl(url: string | undefined, label: string): string {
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
  const deadline = Date.now() + SEED_AUDIO_POLL_TIMEOUT_MS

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
    if (status.status === "FAILED" || status.status === "CANCELLED") {
      throw new Error(
        status.error?.trim() || "Seed Audio 1.5 synthesis failed."
      )
    }
    if (Date.now() >= deadline) {
      throw new Error("Timed out waiting for Seed Audio 1.5 synthesis.")
    }
    await sleep(SEED_AUDIO_POLL_INTERVAL_MS, abortSignal)
  }
}

async function downloadAudioBytes(
  url: string,
  abortSignal?: AbortSignal
): Promise<Uint8Array> {
  assertAllowedRemoteMediaUrl(url)
  const response = await fetch(url, { signal: abortSignal })
  if (!response.ok) {
    throw new Error(
      `Could not download generated voice audio (${response.status}).`
    )
  }
  const declared = Number(response.headers.get("content-length"))
  if (declared > MAX_UPLOAD_BYTES) {
    throw new Error("Generated voice audio exceeds the size limit.")
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new Error("Generated voice audio exceeds the size limit.")
  }
  return bytes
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
      input: payload,
      provider,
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

  const authorization = { Authorization: `Key ${getFalApiKey()}` }

  const submitResponse = await fetch(
    `${FAL_QUEUE_ORIGIN}/${SEED_AUDIO_ENDPOINT}`,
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
  const statusUrl = assertFalQueueUrl(submitted.status_url, "status URL")
  const responseUrl = assertFalQueueUrl(submitted.response_url, "result URL")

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

  const result = (await resultResponse.json()) as FalSeedAudioResultPayload
  const remoteAudioUrl = result.audio?.url
  if (!remoteAudioUrl) {
    throw new Error("Seed Audio 1.5 returned no audio file.")
  }

  const bytes = await downloadAudioBytes(remoteAudioUrl, abortSignal)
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
