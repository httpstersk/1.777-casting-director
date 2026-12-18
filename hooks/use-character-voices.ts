"use client"

import { getDefaultStore, useAtomValue } from "jotai"

import {
  deleteUploadedAndGeneratedMedia,
  uploadCharacterVoice,
} from "@/lib/api"
import {
  activeThreadIdAtom,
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
import { readThreadField, writeThreadField } from "@/lib/runs"
import { getErrorMessage, readFileAsDataUri } from "@/lib/utils"

/** Voice file types the picker offers; the server still checks the real bytes. */
export const CHARACTER_VOICE_ACCEPT =
  ".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a"

/** Why a voice cannot be added right now, or `null` when it can. Used for the control's disabled title. */
export function getVoiceLimitReason(
  voices: Readonly<Record<number, unknown>>,
  slot: number
): string | null {
  if (slot in voices) return null
  return Object.keys(voices).length >= MAX_CHARACTER_VOICES
    ? `A thread can hold ${MAX_CHARACTER_VOICES} voices. Remove one to add another.`
    : null
}

function setUploadState(
  slot: number,
  state: { error?: string; uploading: boolean } | null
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
  const voices = store.get(characterVoicesAtom)
  const discarded = Object.entries(voices).filter(([slot]) =>
    shouldDiscard(Number(slot))
  )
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
      .map(([, voice]) => voice.audioUrl)
      .filter((url) => !auditionAudioUrls.has(url))
  )
}

/** Drops the voices of the main character's ten variants, which a new cast replaces. */
export function discardMainCastVoices(): void {
  discardCharacterVoices((slot) => slot <= FACE_VARIANT_COUNT)
}

/**
 * Adds, replaces, and removes the voice that represents a character in Epic
 * Director renders. A voice belongs to a cast slot, so it survives sheet
 * regeneration and an extra character's portrait swap.
 */
export function useCharacterVoices() {
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const isThreadsHydrated = useAtomValue(isThreadsHydratedAtom)

  /** Converts `file` on the server and makes it the voice for `slot`, replacing any earlier one. */
  async function uploadVoice(slot: number, file: File): Promise<void> {
    const store = getDefaultStore()
    if (!isThreadsHydrated) return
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

    const threadId = activeThreadId
    const attempt = { uploading: true }
    setUploadState(slot, attempt)
    const isCurrentUpload = () =>
      store.get(characterVoiceUploadsAtom)[slot] === attempt

    try {
      const { audioUrl, durationSeconds } = await uploadCharacterVoice({
        dataUri: await readFileAsDataUri(file),
        fileName: file.name,
        slot,
        threadId,
      })

      if (!isCurrentUpload()) {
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
      if (replaced && !auditionUrls.has(replaced.audioUrl)) {
        deleteVoiceFiles([replaced.audioUrl])
      }
      setUploadState(slot, null)
    } catch (error) {
      if (isCurrentUpload()) {
        setUploadState(slot, {
          error: getErrorMessage(error, "Failed to store the voice."),
          uploading: false,
        })
      }
    }
  }

  /** Removes the voice for `slot` and its file. */
  function removeVoice(slot: number): void {
    discardCharacterVoices((candidate) => candidate === slot)
  }

  return { removeVoice, uploadVoice }
}
