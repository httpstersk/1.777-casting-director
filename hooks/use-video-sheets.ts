"use client"

import { getDefaultStore } from "jotai"
import { useCallback } from "react"

import {
  deleteUploadedAndGeneratedMedia,
  fetchVideoSheetUpscale,
  retryVoiceOption as retryVoiceOptionApi,
  streamVideoSheet,
  streamVoiceDesign,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  castingRunAtom,
  castVariantNumbersAtom,
  characterPerformanceNotesAtom,
  characterSheetsRecordAtom,
  characterSheetsStateMapAtom,
  characterVideoSheetsAtom,
  characterVoiceAccentsAtom,
  characterVoicesAtom,
  effectiveVideoModelAtom,
  extraCharactersAtom,
  isThreadsHydratedAtom,
  steeringNotesAtom,
  uploadedCharacterSheetsAtom,
  videoSheetResolutionAtom,
  voiceAuditionsAtom,
} from "@/lib/atoms"
import {
  type DirectorDraftModelId,
  FACE_VARIANT_COUNT,
  PERFORMANCE_NOTES_MAX_LENGTH,
  resolveBurstVideoResolutionForModel,
  resolveCharacterLabel,
  resolveVideoModelOption,
  VOICE_ACCENT_MAX_LENGTH,
} from "@/lib/pipeline/constants"
import type {
  CharacterVideoSheet,
  CharacterVoiceAudition,
  VoiceOptionId,
} from "@/lib/pipeline/types"
import {
  failPendingItems,
  isRunInFlight,
  markError,
  markGenerating,
  resolveAttempt,
  settleRun,
  UNFINISHED_ITEM_MESSAGE,
  UNFINISHED_RUN_MESSAGE,
  updateItemBy,
  withThreadJob,
  writeThreadField,
} from "@/lib/runs"
import { getErrorMessage } from "@/lib/utils"
import {
  canUpscaleVideoSheet,
  isVideoSheetBusy,
  needsVideoSheetGeneration,
  isVoiceAuditionBusy,
  markVideoSheetUpscaleError,
  markVideoSheetUpscaleGenerating,
  markVideoSheetUpscaleReady,
} from "@/lib/video-sheets/machine"

import {
  cancelVoiceEnhancement,
  collectCharacterVoiceUrls,
  getVoiceLimitReason,
} from "./use-character-voices"

/** Removes stored voice/video sheet files from disk; failures are ignored. */
function deleteMediaFiles(urls: readonly string[]): void {
  const localUrls = urls.filter((url) => url.startsWith("/generated/"))
  if (localUrls.length === 0) return
  void deleteUploadedAndGeneratedMedia(localUrls).catch(() => undefined)
}

const voiceControllers = new Map<string, AbortController>()
const videoControllers = new Map<string, AbortController>()

function abortSlotControllers(
  map: Map<string, AbortController>,
  threadId: string,
  shouldAbort: (slot: number) => boolean
): void {
  const prefix = `${threadId}:`
  for (const [key, controller] of map.entries()) {
    if (!key.startsWith(prefix)) continue
    const slot = Number(key.slice(prefix.length))
    if (!shouldAbort(slot)) continue
    controller.abort()
    map.delete(key)
  }
}

/**
 * Drops voice auditions, video sheets, and performance notes for every cast
 * slot `shouldDiscard` accepts, cleaning up any orphaned audio/video files
 * not still referenced as an active character voice.
 */
export function discardCharacterVideoSheets(
  shouldDiscard: (slot: number) => boolean
): void {
  const store = getDefaultStore()
  const activeThreadId = store.get(activeThreadIdAtom)
  abortSlotControllers(voiceControllers, activeThreadId, shouldDiscard)
  abortSlotControllers(videoControllers, activeThreadId, shouldDiscard)
  const activeVoiceUrls = new Set(
    Object.values(store.get(characterVoicesAtom)).map((voice) => voice.audioUrl)
  )
  const auditions = store.get(voiceAuditionsAtom)
  const videoSheets = store.get(characterVideoSheetsAtom)
  const notes = store.get(characterPerformanceNotesAtom)
  const accents = store.get(characterVoiceAccentsAtom)

  const discardedUrls: string[] = []

  const nextAuditions: Record<number, CharacterVoiceAudition> = {}
  for (const [key, audition] of Object.entries(auditions)) {
    const slot = Number(key)
    if (shouldDiscard(slot)) {
      for (const option of audition.options) {
        if (option.audioUrl && !activeVoiceUrls.has(option.audioUrl)) {
          discardedUrls.push(option.audioUrl)
        }
      }
    } else {
      nextAuditions[slot] = audition
    }
  }

  const nextVideoSheets: Record<number, CharacterVideoSheet> = {}
  for (const [key, sheet] of Object.entries(videoSheets)) {
    const slot = Number(key)
    if (shouldDiscard(slot)) {
      if (sheet.videoUrl) discardedUrls.push(sheet.videoUrl)
      if (sheet.upscaledVideoUrl) discardedUrls.push(sheet.upscaledVideoUrl)
    } else {
      nextVideoSheets[slot] = sheet
    }
  }

  const nextNotes: Record<number, string> = {}
  for (const [key, note] of Object.entries(notes)) {
    const slot = Number(key)
    if (!shouldDiscard(slot)) nextNotes[slot] = note
  }

  const nextAccents: Record<number, string> = {}
  for (const [key, accent] of Object.entries(accents)) {
    const slot = Number(key)
    if (!shouldDiscard(slot)) nextAccents[slot] = accent
  }

  store.set(voiceAuditionsAtom, nextAuditions)
  store.set(characterVideoSheetsAtom, nextVideoSheets)
  store.set(characterPerformanceNotesAtom, nextNotes)
  store.set(characterVoiceAccentsAtom, nextAccents)
  deleteMediaFiles(discardedUrls)
}

/** Drops Step 04 voice auditions, video sheets, and notes for main cast slots `1`–`10`. */
export function discardMainCastVideoSheets(): void {
  discardCharacterVideoSheets((slot) => slot <= FACE_VARIANT_COUNT)
}

interface CharacterSlotContext {
  label: string
  sheetImageUrl: string
  steeringNotes?: string
  transformation?: string
  wardrobe?: string
}

/** Reads the ready image sheet and casting metadata for any cast slot (`1`–`21`). */
function readCharacterSlotContext(slot: number): CharacterSlotContext | null {
  const store = getDefaultStore()
  const uploaded = store
    .get(uploadedCharacterSheetsAtom)
    .find((sheet) => sheet.slot === slot)
  const extra = store
    .get(extraCharactersAtom)
    .find((character) => character.slot === slot)
  const variant = store
    .get(castingRunAtom)
    ?.variants.find((item) => item.variantNumber === slot)
  const sheetEntry = store.get(characterSheetsStateMapAtom)[slot]
  const persistedSheet = store.get(characterSheetsRecordAtom)[slot]

  const sheetImageUrl =
    uploaded?.sheetImageUrl ??
    (sheetEntry?.status === "ready" ? sheetEntry.sheetImageUrl : undefined) ??
    persistedSheet?.sheetImageUrl

  if (!sheetImageUrl) return null

  const rawLabel =
    uploaded?.label ??
    extra?.label ??
    sheetEntry?.label ??
    persistedSheet?.label ??
    variant?.label

  const label = resolveCharacterLabel(slot, rawLabel)
  const steeringNotes = store.get(steeringNotesAtom).trim() || undefined
  const transformation = variant?.transformation?.trim() || undefined
  const wardrobe =
    variant?.wardrobe?.trim() || extra?.wardrobeNotes?.trim() || undefined

  return {
    label,
    sheetImageUrl,
    steeringNotes,
    transformation,
    wardrobe,
  }
}

function startSlotController(
  map: Map<string, AbortController>,
  key: string
): AbortController {
  map.get(key)?.abort()
  const controller = new AbortController()
  map.set(key, controller)
  return controller
}

function abortThreadControllers(
  map: Map<string, AbortController>,
  threadId: string
): void {
  const prefix = `${threadId}:`
  for (const [key, controller] of map.entries()) {
    if (!key.startsWith(prefix)) continue
    controller.abort()
    map.delete(key)
  }
}

/**
 * Custom hook managing Step 04 · Video Sheets:
 * - Designing 3 contrasting character voice auditions with Seed Audio 1.5
 *   (`POST /api/voice-design`), per-option retry (`PUT /api/voice-design`), and
 *   binding the user's chosen option directly into `characterVoicesAtom`.
 * - Directing and rendering a 10-second split-screen Character Video Sheet
 *   (left: talking close-up + right: simultaneous silent full-body turnaround)
 *   per character (`POST /api/video-sheets`) and completing 480p drafts at
 *   1080p (`POST /api/video-sheets/upscale`).
 */
export function useVideoSheets() {
  const abortVideoSheetRuns = useCallback((threadId: string) => {
    abortThreadControllers(voiceControllers, threadId)
    abortThreadControllers(videoControllers, threadId)
  }, [])

  /** Saves per-character signature moves & demeanor notes (used for both Voice Design and Video Sheet). */
  function setCharacterPerformanceNotes(slot: number, notes: string): void {
    const trimmedSlice = notes.slice(0, PERFORMANCE_NOTES_MAX_LENGTH)
    getDefaultStore().set(characterPerformanceNotesAtom, (prev) => {
      if (!trimmedSlice) {
        if (!(slot in prev)) return prev
        const next = { ...prev }
        delete next[slot]
        return next
      }
      return { ...prev, [slot]: trimmedSlice }
    })
  }

  /** Saves an optional per-character voice accent override (used for Voice Design, Video Sheet, and Epic Director). */
  function setCharacterVoiceAccent(slot: number, accent: string): void {
    const normalized = accent.trim().slice(0, VOICE_ACCENT_MAX_LENGTH)
    getDefaultStore().set(characterVoiceAccentsAtom, (prev) => {
      if (!normalized) {
        if (!(slot in prev)) return prev
        const next = { ...prev }
        delete next[slot]
        return next
      }
      if (prev[slot] === normalized) return prev
      return { ...prev, [slot]: normalized }
    })
  }

  /** Toggles whether a character's Video Sheet is sent as a `@Video` reference to Epic Director. */
  function toggleVideoSheetUseInDirector(
    slot: number,
    checked?: boolean
  ): void {
    const store = getDefaultStore()
    store.set(characterVideoSheetsAtom, (prev) => {
      const current = prev[slot]
      if (!current) return prev
      const nextChecked = checked ?? !current.useInDirector
      if (nextChecked === current.useInDirector) return prev
      return {
        ...prev,
        [slot]: { ...current, useInDirector: nextChecked },
      }
    })
  }

  /**
   * Streams `POST /api/voice-design` to invent 3 contrasting personas (`A`, `B`, `C`)
   * describing the person behind each voice and synthesize them via Seed Audio 1.5.
   */
  async function designCharacterVoices(
    slot: number,
    directionNote?: string
  ): Promise<void> {
    const store = getDefaultStore()
    if (!store.get(isThreadsHydratedAtom)) return
    const currentAudition = store.get(voiceAuditionsAtom)[slot]
    if (isVoiceAuditionBusy(currentAudition)) return

    const context = readCharacterSlotContext(slot)
    if (!context) return

    const threadId = store.get(activeThreadIdAtom)
    const key = `${threadId}:${slot}`
    const controller = startSlotController(voiceControllers, key)

    const note =
      directionNote?.trim() ||
      store.get(characterPerformanceNotesAtom)[slot]?.trim() ||
      undefined
    const voiceAccent =
      store.get(characterVoiceAccentsAtom)[slot]?.trim() || undefined

    const previousAudioUrls = (currentAudition?.options ?? [])
      .map((option) => option.audioUrl)
      .filter((url): url is string => Boolean(url))
    const activeVoiceUrl = store.get(characterVoicesAtom)[slot]?.audioUrl
    const replaceableAudioUrls = previousAudioUrls.filter(
      (url) => url !== activeVoiceUrl
    )

    const startedAt = Date.now()
    writeThreadField(threadId, "voiceAuditions", (prev) => ({
      ...prev,
      [slot]: {
        directionNote: note,
        message: "Voice Designer is reading the character sheet…",
        options: [],
        startedAt,
        status: "directing",
        ...(voiceAccent ? { voiceAccent } : {}),
      },
    }))

    if (replaceableAudioUrls.length > 0) {
      deleteMediaFiles(replaceableAudioUrls)
    }

    await withThreadJob(
      threadId,
      async () => {
        try {
          await streamVoiceDesign(
        {
          directionNote: note,
          label: context.label,
          sheetImageUrl: context.sheetImageUrl,
          slot,
          steeringNotes: context.steeringNotes,
          threadId,
          transformation: context.transformation,
          ...(voiceAccent ? { voiceAccent } : {}),
          wardrobe: context.wardrobe,
        },
        (event) => {
          if (controller.signal.aborted) return

          if (event.type === "status") {
            writeThreadField(threadId, "voiceAuditions", (prev) => {
              const current = prev[slot]
              if (!current) return prev
              return {
                ...prev,
                [slot]: { ...current, message: event.message },
              }
            })
            return
          }

          if (event.type === "voice.plan") {
            const optionStart = Date.now()
            writeThreadField(threadId, "voiceAuditions", (prev) => {
              const current = prev[slot]
              return {
                ...prev,
                [slot]: {
                  characterRead: event.characterRead,
                  directionNote: current?.directionNote ?? note,
                  message:
                    "Synthesizing 3 voice auditions with Seed Audio 1.5…",
                  options: event.options.map((spec) => ({
                    ...spec,
                    startedAt: optionStart,
                    status: "generating",
                  })),
                  startedAt: current?.startedAt ?? startedAt,
                  status: "generating",
                  ...(current?.voiceAccent || voiceAccent
                    ? { voiceAccent: current?.voiceAccent ?? voiceAccent }
                    : {}),
                },
              }
            })
            return
          }

          if (event.type === "voice.option") {
            writeThreadField(threadId, "voiceAuditions", (prev) => {
              const current = prev[slot]
              if (!current) return prev
              return {
                ...prev,
                [slot]: {
                  ...current,
                  options: updateItemBy(
                    current.options,
                    (item) => item.optionId,
                    event.option.optionId,
                    () => event.option
                  ),
                },
              }
            })
            return
          }

          if (event.type === "done") {
            writeThreadField(threadId, "voiceAuditions", (prev) => {
              const current = prev[slot]
              if (!current) return prev
              return {
                ...prev,
                [slot]: {
                  ...current,
                  message: undefined,
                  status: "done",
                  options: failPendingItems(
                    current.options,
                    UNFINISHED_ITEM_MESSAGE
                  ),
                },
              }
            })
          }
        },
        controller.signal
      )
      if (controller.signal.aborted) return

      writeThreadField(threadId, "voiceAuditions", (prev) => {
        const current = prev[slot]
        if (!current || !isRunInFlight(current)) return prev
        const { error, items, status } = settleRun(
          current.options,
          UNFINISHED_RUN_MESSAGE
        )
        return {
          ...prev,
          [slot]: {
            ...current,
            error,
            message: undefined,
            options: items,
            status,
          },
        }
      })
    } catch (error) {
      if (controller.signal.aborted) return
      const message = getErrorMessage(error, "Voice design failed.")
      writeThreadField(threadId, "voiceAuditions", (prev) => {
        const current = prev[slot]
        return {
          ...prev,
          [slot]: {
            characterRead: current?.characterRead,
            directionNote: current?.directionNote ?? note,
            error: message,
            options: failPendingItems(current?.options ?? [], message),
            selectedOptionId: current?.selectedOptionId,
            status: "error",
            ...(current?.voiceAccent || voiceAccent
              ? { voiceAccent: current?.voiceAccent ?? voiceAccent }
              : {}),
          },
        }
      })
        }
      },
      () => {
        if (voiceControllers.get(key) === controller) {
          voiceControllers.delete(key)
        }
      }
    )
  }

  /** Re-synthesizes a single failed Seed Audio 1.5 audition option without re-running the Voice Designer agent. */
  async function retryVoiceOption(
    slot: number,
    optionId: VoiceOptionId
  ): Promise<void> {
    const store = getDefaultStore()
    if (!store.get(isThreadsHydratedAtom)) return
    const audition = store.get(voiceAuditionsAtom)[slot]
    const target = audition?.options.find((item) => item.optionId === optionId)
    if (!audition || !target || target.status === "generating") return

    const threadId = store.get(activeThreadIdAtom)
    const startedAt = Date.now()

    writeThreadField(threadId, "voiceAuditions", (prev) => {
      const current = prev[slot]
      if (!current) return prev
      return {
        ...prev,
        [slot]: {
          ...current,
          options: updateItemBy(
            current.options,
            (item) => item.optionId,
            optionId,
            (item) => markGenerating(item, startedAt)
          ),
        },
      }
    })

    await withThreadJob(threadId, async () => {
      try {
        const refreshed = await retryVoiceOptionApi({
        option: {
          optionId: target.optionId,
          personaDescription: target.personaDescription,
          sampleLine: target.sampleLine,
          seedAudioPrompt: target.seedAudioPrompt,
          title: target.title,
        },
        slot,
        threadId,
      })

      writeThreadField(threadId, "voiceAuditions", (prev) => {
        const current = prev[slot]
        if (!current) return prev
        return {
          ...prev,
          [slot]: {
            ...current,
            options: updateItemBy(
              current.options,
              (item) => item.optionId,
              optionId,
              (item) => resolveAttempt(item, startedAt, () => refreshed)
            ),
          },
        }
      })
    } catch (error) {
      const message = getErrorMessage(error, "Voice synthesis retry failed.")
      writeThreadField(threadId, "voiceAuditions", (prev) => {
        const current = prev[slot]
        if (!current) return prev
        return {
          ...prev,
          [slot]: {
            ...current,
            options: updateItemBy(
              current.options,
              (item) => item.optionId,
              optionId,
              (item) =>
                resolveAttempt(item, startedAt, () => markError(item, message))
            ),
          },
        }
      })
      }
    })
  }

  /** Binds a ready Seed Audio 1.5 audition option directly into `characterVoicesAtom[slot]`. */
  function selectVoiceOption(slot: number, optionId: VoiceOptionId): void {
    const store = getDefaultStore()
    const audition = store.get(voiceAuditionsAtom)[slot]
    const option = audition?.options.find((item) => item.optionId === optionId)
    if (!audition || !option || option.status !== "ready" || !option.audioUrl) {
      return
    }

    const voices = store.get(characterVoicesAtom)
    if (getVoiceLimitReason(voices, slot)) return

    cancelVoiceEnhancement(store.get(activeThreadIdAtom), slot)

    const replaced = voices[slot]
    const auditionUrls = new Set(
      audition.options
        .map((item) => item.audioUrl)
        .filter((url): url is string => Boolean(url))
    )

    store.set(characterVoicesAtom, (prev) => ({
      ...prev,
      [slot]: {
        audioUrl: option.audioUrl!,
        durationSeconds: option.durationSeconds ?? 0,
        fileName: `${option.title}.mp3`,
        personaDescription: option.personaDescription,
        personaTitle: option.title,
        source: "generated",
      },
    }))

    store.set(voiceAuditionsAtom, (prev) => {
      const current = prev[slot]
      if (!current) return prev
      return {
        ...prev,
        [slot]: { ...current, selectedOptionId: optionId },
      }
    })

    if (replaced) {
      const obsoleteUrls = collectCharacterVoiceUrls(replaced).filter(
        (url) => url !== option.audioUrl && !auditionUrls.has(url)
      )
      if (obsoleteUrls.length > 0) {
        deleteMediaFiles(obsoleteUrls)
      }
    }
  }

  /** Designs 3 Seed Audio 1.5 voices in parallel for every cast slot that has a ready image sheet and no voice yet. */
  async function designMissingVoices(): Promise<void> {
    const store = getDefaultStore()
    if (!store.get(isThreadsHydratedAtom)) return
    const cast = store.get(castVariantNumbersAtom)
    const voices = store.get(characterVoicesAtom)
    const auditions = store.get(voiceAuditionsAtom)

    const targets = cast.filter(
      (slot) =>
        !voices[slot] &&
        !isVoiceAuditionBusy(auditions[slot]) &&
        Boolean(readCharacterSlotContext(slot))
    )
    if (targets.length === 0) return

    await Promise.all(targets.map((slot) => designCharacterVoices(slot)))
  }

  /**
   * Streams `POST /api/video-sheets` to direct and render a 10-second split-screen
   * Character Video Sheet (left: talking close-up + right: simultaneous silent
   * full-body turnaround & signature move) for `slot`.
   */
  async function generateCharacterVideoSheet(slot: number): Promise<void> {
    const store = getDefaultStore()
    if (!store.get(isThreadsHydratedAtom)) return
    const existing = store.get(characterVideoSheetsAtom)[slot]
    if (isVideoSheetBusy(existing)) return

    const context = readCharacterSlotContext(slot)
    const voice = store.get(characterVoicesAtom)[slot]
    if (!context || !voice?.audioUrl) return

    const threadId = store.get(activeThreadIdAtom)
    const key = `${threadId}:${slot}`
    const controller = startSlotController(videoControllers, key)

    const videoModel = store.get(effectiveVideoModelAtom)
    const modelOption = resolveVideoModelOption(videoModel)
    const resolution = resolveBurstVideoResolutionForModel(
      store.get(videoSheetResolutionAtom),
      videoModel
    )
    const signatureNotes =
      store.get(characterPerformanceNotesAtom)[slot]?.trim() || undefined
    const voiceAccent =
      store.get(characterVoiceAccentsAtom)[slot]?.trim() || undefined
    const audition = store.get(voiceAuditionsAtom)[slot]
    const selectedOption = audition?.options.find(
      (item) => item.audioUrl === voice.audioUrl
    )
    const preserveUseInDirector = existing?.useInDirector ?? true

    const startedAt = Date.now()
    writeThreadField(threadId, "characterVideoSheets", (prev) => ({
      ...prev,
      [slot]: {
        ...(prev[slot] ?? {}),
        error: undefined,
        label: context.label,
        message:
          "Video Sheet Director is studying the character sheet & voice…",
        resolution,
        signatureNotes,
        sourceSheetImageUrl: context.sheetImageUrl,
        sourceVoiceAccent: voiceAccent,
        sourceVoiceAudioUrl: voice.audioUrl,
        startedAt,
        status: "directing",
        upscaleError: undefined,
        upscaleStartedAt: undefined,
        upscaleStatus: undefined,
        useInDirector: preserveUseInDirector,
        variantNumber: slot,
        videoModel,
      },
    }))

    await withThreadJob(
      threadId,
      async () => {
        try {
          await streamVideoSheet(
        {
          label: context.label,
          resolution,
          sheetImageUrl: context.sheetImageUrl,
          signatureNotes,
          slot,
          steeringNotes: context.steeringNotes,
          threadId,
          transformation: context.transformation,
          videoModel,
          ...(voiceAccent ? { voiceAccent } : {}),
          voiceAudioUrl: voice.audioUrl,
          voicePersonaDescription: voice.personaDescription,
          voicePersonaTitle: voice.personaTitle,
          voiceSampleLine: selectedOption?.sampleLine,
          wardrobe: context.wardrobe,
        },
        (event) => {
          if (controller.signal.aborted) return

          if (event.type === "status") {
            writeThreadField(threadId, "characterVideoSheets", (prev) => {
              const current = prev[slot]
              if (!current) return prev
              return {
                ...prev,
                [slot]: { ...current, message: event.message },
              }
            })
            return
          }

          if (event.type === "videoSheet.plan") {
            writeThreadField(threadId, "characterVideoSheets", (prev) => {
              const current = prev[slot]
              if (!current) return prev
              return {
                ...prev,
                [slot]: {
                  ...current,
                  message: `Rendering 10s Video Sheet on ${modelOption.longLabel} (${resolution})…`,
                  prompt: event.plan.prompt,
                  signatureMoveSummary: event.plan.signatureMoveSummary,
                  spokenLine: event.plan.spokenLine,
                  status: "generating",
                },
              }
            })
            return
          }

          if (event.type === "videoSheet.result") {
            const { result } = event
            writeThreadField(threadId, "characterVideoSheets", (prev) => {
              const current = prev[slot]
              if (!current) return prev
              if (result.status === "ready" && result.videoUrl) {
                return {
                  ...prev,
                  [slot]: {
                    ...current,
                    draftId: result.draftId,
                    draftModelId: result.draftModelId,
                    durationSeconds: result.durationSeconds,
                    error: undefined,
                    message: undefined,
                    prompt: result.prompt,
                    resolution: result.resolution ?? resolution,
                    signatureMoveSummary: result.signatureMoveSummary,
                    spokenLine: result.spokenLine,
                    startedAt: undefined,
                    status: "done",
                    upscaledVideoUrl: undefined,
                    upscaleError: undefined,
                    upscaleStartedAt: undefined,
                    upscaleStatus: undefined,
                    videoModel: result.videoModel ?? videoModel,
                    videoUrl: result.videoUrl,
                  },
                }
              }

              return {
                ...prev,
                [slot]: {
                  ...current,
                  durationSeconds: result.durationSeconds,
                  error: result.error ?? "Video sheet generation failed.",
                  message: undefined,
                  prompt: result.prompt,
                  resolution: result.resolution ?? resolution,
                  signatureMoveSummary: result.signatureMoveSummary,
                  spokenLine: result.spokenLine,
                  startedAt: undefined,
                  status: "error",
                  videoModel: result.videoModel ?? videoModel,
                },
              }
            })
            return
          }

          if (event.type === "done") {
            writeThreadField(threadId, "characterVideoSheets", (prev) => {
              const current = prev[slot]
              if (!current || !isRunInFlight(current)) return prev
              return {
                ...prev,
                [slot]: {
                  ...current,
                  error: UNFINISHED_RUN_MESSAGE,
                  message: undefined,
                  startedAt: undefined,
                  status: "error",
                },
              }
            })
          }
        },
        controller.signal
      )
      if (controller.signal.aborted) return

      writeThreadField(threadId, "characterVideoSheets", (prev) => {
        const current = prev[slot]
        if (!current || !isRunInFlight(current)) return prev
        return {
          ...prev,
          [slot]: {
            ...current,
            error: UNFINISHED_RUN_MESSAGE,
            message: undefined,
            startedAt: undefined,
            status: "error",
          },
        }
      })
    } catch (error) {
      if (controller.signal.aborted) return
      const message = getErrorMessage(error, "Video sheet generation failed.")
      writeThreadField(threadId, "characterVideoSheets", (prev) => {
        const current = prev[slot]
        if (!current) return prev
        return {
          ...prev,
          [slot]: {
            ...current,
            error: message,
            message: undefined,
            startedAt: undefined,
            status: "error",
          },
        }
      })
        }
      },
      () => {
        if (videoControllers.get(key) === controller) {
          videoControllers.delete(key)
        }
      }
    )
  }

  /** Generates Video Sheets in parallel for every cast slot with a ready image sheet + voice that lacks a fresh sheet. */
  async function generateAllVideoSheets(): Promise<void> {
    const store = getDefaultStore()
    if (!store.get(isThreadsHydratedAtom)) return
    const cast = store.get(castVariantNumbersAtom)
    const voices = store.get(characterVoicesAtom)
    const videoSheets = store.get(characterVideoSheetsAtom)
    const voiceAccents = store.get(characterVoiceAccentsAtom)

    const targets = cast.filter((slot) => {
      const context = readCharacterSlotContext(slot)
      const voice = voices[slot]
      const sheet = videoSheets[slot]
      return needsVideoSheetGeneration({
        sheet,
        sheetImageUrl: context?.sheetImageUrl,
        voiceAccent: voiceAccents[slot] ?? "",
        voiceAudioUrl: voice?.audioUrl,
      })
    })
    if (targets.length === 0) return

    await Promise.all(targets.map((slot) => generateCharacterVideoSheet(slot)))
  }

  /** Completes a 480p Draft Character Video Sheet at 1080p from its captured fal `draftId`. */
  async function upscaleCharacterVideoSheet(slot: number): Promise<void> {
    const store = getDefaultStore()
    if (!store.get(isThreadsHydratedAtom)) return
    const target = store.get(characterVideoSheetsAtom)[slot]
    if (!canUpscaleVideoSheet(target)) return

    const threadId = store.get(activeThreadIdAtom)
    const { draftId, draftModelId } = target
    const startedAt = Date.now()

    writeThreadField(threadId, "characterVideoSheets", (prev) => {
      const current = prev[slot]
      if (!current) return prev
      return {
        ...prev,
        [slot]: markVideoSheetUpscaleGenerating(current, startedAt),
      }
    })

    const isStillSameDraft = (sheet: CharacterVideoSheet) =>
      sheet.draftId === draftId && sheet.upscaleStartedAt === startedAt

    await withThreadJob(threadId, async () => {
      try {
        const { videoUrl } = await fetchVideoSheetUpscale({
        draftId,
        draftModelId: draftModelId as DirectorDraftModelId,
        slot,
        threadId,
      })

      writeThreadField(threadId, "characterVideoSheets", (prev) => {
        const current = prev[slot]
        if (!current || !isStillSameDraft(current)) return prev
        return {
          ...prev,
          [slot]: markVideoSheetUpscaleReady(current, videoUrl),
        }
      })
    } catch (error) {
      const message = getErrorMessage(
        error,
        "Video sheet 1080p upscale failed."
      )
      writeThreadField(threadId, "characterVideoSheets", (prev) => {
        const current = prev[slot]
        if (!current || !isStillSameDraft(current)) return prev
        return {
          ...prev,
          [slot]: markVideoSheetUpscaleError(current, message),
        }
      })
      }
    })
  }

  return {
    abortVideoSheetRuns,
    designCharacterVoices,
    designMissingVoices,
    generateAllVideoSheets,
    generateCharacterVideoSheet,
    retryVoiceOption,
    selectVoiceOption,
    setCharacterPerformanceNotes,
    setCharacterVoiceAccent,
    toggleVideoSheetUseInDirector,
    upscaleCharacterVideoSheet,
  }
}
