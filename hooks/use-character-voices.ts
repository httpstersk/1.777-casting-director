"use client"

import { getDefaultStore } from "jotai"

import {
  deleteUploadedAndGeneratedMedia,
  enhanceCharacterVoice,
  uploadCharacterVoice,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  type CharacterVoiceUploadState,
  characterVoicesAtom,
  characterVoiceUploadsAtom,
  isThreadsHydratedAtom,
  voiceAuditionsAtom,
} from "@/lib/atoms"
import {
  FACE_VARIANT_COUNT,
  MAX_CHARACTER_VOICES,
  MAX_UPLOAD_BYTES,
} from "@/lib/pipeline/constants"
import type { CharacterVoice } from "@/lib/pipeline/types"
import {
  beginThreadJob,
  isActiveThread,
  readThreadField,
  writeThreadField,
} from "@/lib/runs"
import { getErrorMessage, readFileAsDataUri } from "@/lib/utils"

/** Active voice enhancement abort controllers keyed by `${threadId}:${slot}`. */
const enhanceControllers = new Map<string, AbortController>()

function enhanceJobKey(threadId: string, slot: number): string {
  return `${threadId}:${slot}`
}

/** Cancels an in-flight voice enhancement for `(threadId, slot)`, if any. */
export function cancelVoiceEnhancement(threadId: string, slot: number): void {
  const key = enhanceJobKey(threadId, slot)
  const controller = enhanceControllers.get(key)
  if (!controller) return
  enhanceControllers.delete(key)
  controller.abort()
}

/** Cancels all in-flight voice enhancements belonging to `threadId` (or all threads when omitted). */
export function abortVoiceEnhancementRuns(threadId?: string): void {
  for (const [key, controller] of enhanceControllers.entries()) {
    if (!threadId || key.startsWith(`${threadId}:`)) {
      enhanceControllers.delete(key)
      controller.abort()
    }
  }
}

/** Returns every distinct `/generated/...` audio URL held by a `CharacterVoice` (active, original, enhanced). */
export function collectCharacterVoiceUrls(
  voice: CharacterVoice | null | undefined
): string[] {
  if (!voice) return []
  return [
    ...new Set(
      [voice.audioUrl, voice.originalAudioUrl, voice.enhancedAudioUrl].filter(
        (url): url is string => Boolean(url)
      )
    ),
  ]
}

/** Voice file types the picker offers; the server still checks the real bytes. */
export const CHARACTER_VOICE_ACCEPT =
  ".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a"

/** Message shown when a thread has reached {@link MAX_CHARACTER_VOICES}. */
export const VOICE_LIMIT_MESSAGE = `A thread can hold ${MAX_CHARACTER_VOICES} voices. Remove one to add another.`

/** Why a voice cannot be added right now, or `null` when it can. Used for the control's disabled title. */
export function getVoiceLimitReason(
  voices: Readonly<Record<number, unknown>>,
  slot: number
): string | null {
  if (slot in voices) return null
  return Object.keys(voices).length >= MAX_CHARACTER_VOICES
    ? VOICE_LIMIT_MESSAGE
    : null
}

function setUploadState(
  slot: number,
  state: CharacterVoiceUploadState | null
): void {
  getDefaultStore().set(characterVoiceUploadsAtom, (prev) => {
    const next = { ...prev }
    if (state) next[slot] = state
    else delete next[slot]
    return next
  })
}

/** Removes stored voice files from disk; a file left behind is only wasted space, so failures are ignored. */
function deleteVoiceFiles(urls: readonly string[]): void {
  if (urls.length === 0) return
  void deleteUploadedAndGeneratedMedia(urls).catch(() => undefined)
}

/**
 * Drops the voices of every cast slot `shouldDiscard` accepts, along with their
 * files. Used when the character a voice belongs to goes away.
 */
export function discardCharacterVoices(
  shouldDiscard: (slot: number) => boolean
): void {
  const store = getDefaultStore()
  const activeThreadId = store.get(activeThreadIdAtom)
  const voices = store.get(characterVoicesAtom)
  const discarded = Object.entries(voices).filter(([slot]) =>
    shouldDiscard(Number(slot))
  )
  for (const [slot] of discarded) {
    cancelVoiceEnhancement(activeThreadId, Number(slot))
  }
  store.set(characterVoiceUploadsAtom, (prev) =>
    Object.fromEntries(
      Object.entries(prev).filter(([slot]) => !shouldDiscard(Number(slot)))
    )
  )
  if (discarded.length === 0) return

  const auditions = store.get(voiceAuditionsAtom)
  const auditionAudioUrls = new Set(
    Object.values(auditions).flatMap((audition) =>
      audition.options
        .map((option) => option.audioUrl)
        .filter((url): url is string => Boolean(url))
    )
  )

  store.set(
    characterVoicesAtom,
    Object.fromEntries(
      Object.entries(voices).filter(([slot]) => !shouldDiscard(Number(slot)))
    )
  )
  store.set(voiceAuditionsAtom, (prev) =>
    Object.fromEntries(
      Object.entries(prev).map(([slotKey, audition]) => {
        const slot = Number(slotKey)
        if (!shouldDiscard(slot) || !audition.selectedOptionId) {
          return [slot, audition]
        }
        return [slot, { ...audition, selectedOptionId: undefined }]
      })
    )
  )
  deleteVoiceFiles(
    discarded
      .flatMap(([, voice]) => collectCharacterVoiceUrls(voice))
      .filter((url) => !auditionAudioUrls.has(url))
  )
}

/** Drops the voices of the main character's ten variants, which a new cast replaces. */
export function discardMainCastVoices(): void {
  discardCharacterVoices((slot) => slot <= FACE_VARIANT_COUNT)
}

/**
 * Adds, replaces, enhances, toggles, and removes the voice that represents a
 * character in Epic Director renders. A voice belongs to a cast slot, so it
 * survives sheet regeneration and an extra character's portrait swap.
 */
export function useCharacterVoices() {
  /** Converts `file` on the server and makes it the voice for `slot`, replacing any earlier one. */
  async function uploadVoice(slot: number, file: File): Promise<void> {
    const store = getDefaultStore()
    if (!store.get(isThreadsHydratedAtom)) return
    if (store.get(characterVoiceUploadsAtom)[slot]?.uploading) return

    const limitReason = getVoiceLimitReason(
      store.get(characterVoicesAtom),
      slot
    )
    if (limitReason) {
      setUploadState(slot, { error: limitReason, uploading: false })
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadState(slot, {
        error: "Voice files can be up to 25 MB.",
        uploading: false,
      })
      return
    }

    const threadId = store.get(activeThreadIdAtom)
    cancelVoiceEnhancement(threadId, slot)
    const attempt: CharacterVoiceUploadState = {
      phase: "converting",
      uploading: true,
    }
    setUploadState(slot, attempt)
    const isCurrentUpload = () =>
      isActiveThread(threadId) &&
      store.get(characterVoiceUploadsAtom)[slot] === attempt

    try {
      const { audioUrl, durationSeconds } = await uploadCharacterVoice({
        dataUri: await readFileAsDataUri(file),
        fileName: file.name,
        slot,
        threadId,
      })

      if (
        isActiveThread(threadId) &&
        store.get(characterVoiceUploadsAtom)[slot] !== attempt
      ) {
        deleteVoiceFiles([audioUrl])
        return
      }

      // The upload belongs to the thread that started it, so it still lands
      // when the user switched to another thread while it converted.
      const replaced = readThreadField(threadId, "characterVoices")?.[slot]
      const auditionForSlot = readThreadField(threadId, "voiceAuditions")?.[
        slot
      ]
      const auditionUrls = new Set(
        (auditionForSlot?.options ?? [])
          .map((option) => option.audioUrl)
          .filter((url): url is string => Boolean(url))
      )
      writeThreadField(threadId, "characterVoices", (prev) => ({
        ...prev,
        [slot]: {
          audioUrl,
          durationSeconds,
          fileName: file.name,
          source: "uploaded",
        },
      }))
      if (auditionForSlot?.selectedOptionId) {
        writeThreadField(threadId, "voiceAuditions", (prev) => {
          const current = prev[slot]
          if (!current) return prev
          return {
            ...prev,
            [slot]: { ...current, selectedOptionId: undefined },
          }
        })
      }
      if (replaced) {
        deleteVoiceFiles(
          collectCharacterVoiceUrls(replaced).filter(
            (url) => url !== audioUrl && !auditionUrls.has(url)
          )
        )
      }
      if (isCurrentUpload()) {
        setUploadState(slot, null)
      }
    } catch (error) {
      if (isCurrentUpload()) {
        setUploadState(slot, {
          error: getErrorMessage(error, "Failed to store the voice."),
          uploading: false,
        })
      }
    }
  }

  /**
   * Enhances an uploaded voice via `veed/clean-audio` + local `ffmpeg` polish,
   * preserving `originalAudioUrl` so the user can A/B toggle Original ↔ Enhanced.
   */
  async function enhanceVoice(slot: number): Promise<void> {
    const store = getDefaultStore()
    if (!store.get(isThreadsHydratedAtom)) return
    if (store.get(characterVoiceUploadsAtom)[slot]?.uploading) return

    const threadId = store.get(activeThreadIdAtom)
    const key = enhanceJobKey(threadId, slot)
    if (enhanceControllers.has(key)) return

    const voice = store.get(characterVoicesAtom)[slot]
    if (!voice || voice.source === "generated" || voice.enhancedAudioUrl) {
      return
    }

    const sourceUrl = voice.originalAudioUrl ?? voice.audioUrl
    const controller = new AbortController()
    enhanceControllers.set(key, controller)
    const releaseJob = beginThreadJob(threadId)

    const attempt: CharacterVoiceUploadState = {
      phase: "enhancing",
      uploading: true,
    }
    setUploadState(slot, attempt)
    const isCurrentUiAttempt = () =>
      isActiveThread(threadId) &&
      store.get(characterVoiceUploadsAtom)[slot] === attempt

    try {
      const enhanced = await enhanceCharacterVoice(
        {
          audioUrl: sourceUrl,
          slot,
          threadId,
        },
        controller.signal
      )

      const currentVoice = readThreadField(threadId, "characterVoices")?.[slot]
      const currentSource =
        currentVoice?.originalAudioUrl ?? currentVoice?.audioUrl
      if (
        controller.signal.aborted ||
        !currentVoice ||
        currentVoice.source === "generated" ||
        currentSource !== sourceUrl
      ) {
        deleteVoiceFiles([enhanced.audioUrl])
        return
      }

      writeThreadField(threadId, "characterVoices", (prev) => {
        const latest = prev[slot]
        if (!latest) return prev
        return {
          ...prev,
          [slot]: {
            ...latest,
            audioUrl: enhanced.audioUrl,
            durationSeconds: enhanced.durationSeconds,
            enhancedAudioUrl: enhanced.audioUrl,
            originalAudioUrl: latest.originalAudioUrl ?? latest.audioUrl,
          },
        }
      })

      if (isCurrentUiAttempt()) {
        setUploadState(slot, null)
      }
    } catch (error) {
      if (controller.signal.aborted) return
      if (isCurrentUiAttempt()) {
        setUploadState(slot, {
          error: getErrorMessage(error, "Failed to enhance the voice."),
          uploading: false,
        })
      }
    } finally {
      if (enhanceControllers.get(key) === controller) {
        enhanceControllers.delete(key)
      }
      releaseJob()
    }
  }

  /** Switches an enhanced uploaded voice between its enhanced and original MP3 without re-processing. */
  function toggleEnhancedVoice(slot: number): void {
    const store = getDefaultStore()
    if (!store.get(isThreadsHydratedAtom)) return
    const activeThreadId = store.get(activeThreadIdAtom)
    const voice = store.get(characterVoicesAtom)[slot]
    if (!voice?.originalAudioUrl || !voice.enhancedAudioUrl) return

    const nextAudioUrl =
      voice.audioUrl === voice.enhancedAudioUrl
        ? voice.originalAudioUrl
        : voice.enhancedAudioUrl

    writeThreadField(activeThreadId, "characterVoices", (prev) => {
      const latest = prev[slot]
      if (!latest?.originalAudioUrl || !latest.enhancedAudioUrl) return prev
      return {
        ...prev,
        [slot]: {
          ...latest,
          audioUrl: nextAudioUrl,
        },
      }
    })
  }

  /** Removes the voice for `slot` and its file(s). */
  function removeVoice(slot: number): void {
    discardCharacterVoices((candidate) => candidate === slot)
  }

  return {
    abortVoiceRuns: abortVoiceEnhancementRuns,
    enhanceVoice,
    removeVoice,
    toggleEnhancedVoice,
    uploadVoice,
  }
}
