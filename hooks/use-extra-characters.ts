"use client"

import { useQueryClient } from "@tanstack/react-query"
import { getDefaultStore, useAtom, useAtomValue, useSetAtom } from "jotai"

import { castingQueryKeys } from "@/lib/api"
import {
  activeThreadIdAtom,
  characterSheetsRecordAtom,
  extraCharactersAtom,
  isThreadsHydratedAtom,
  requestCanvasFocusAtom,
} from "@/lib/atoms"
import {
  EXTRA_CHARACTER_LABEL_MAX_LENGTH,
  FIRST_EXTRA_CHARACTER_SLOT,
  MAX_EXTRA_CHARACTERS,
  MAX_WARDROBE_IMAGES,
  WARDROBE_NOTES_MAX_LENGTH,
} from "@/lib/pipeline/constants"
import type { ExtraCharacter } from "@/lib/pipeline/types"
import {
  persistDataUriAndApply,
  readWardrobeImageFiles,
  replaceFirstMediaMatch,
} from "@/lib/runs"
import { readFileAsDataUri } from "@/lib/utils"

import { discardCharacterVoices } from "./use-character-voices"
import { discardCharacterVideoSheets } from "./use-video-sheets"
import type { UseWardrobeAnalysis } from "./use-wardrobe-analysis"

/** Options for {@link useExtraCharacters}. */
export interface UseExtraCharactersOptions {
  /** Shared wardrobe vision analysis controller. */
  wardrobeAnalysis: UseWardrobeAnalysis
}

/**
 * Manages additional characters in Step 01 · Reference: uploading one or many
 * portraits, persisting them to `public/generated/<threadId>/01-uploads/`, and
 * keeping each character's sheet in step with its portrait and wardrobe.
 *
 * Each character holds a reserved cast slot (`11`–`15`), which keys its sheet
 * record and query. Sheet generation itself lives in
 * `useCharacterSheetsQueries`, which treats every character here as ready.
 */
export function useExtraCharacters({
  wardrobeAnalysis,
}: UseExtraCharactersOptions) {
  const queryClient = useQueryClient()
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const isThreadsHydrated = useAtomValue(isThreadsHydratedAtom)
  const [extraCharacters, setExtraCharacters] = useAtom(extraCharactersAtom)
  const setCharacterSheetsRecord = useSetAtom(characterSheetsRecordAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)
  const isCurrentThread = () =>
    getDefaultStore().get(activeThreadIdAtom) === activeThreadId

  function updateExtraCharacter(
    id: string,
    patch: Partial<Omit<ExtraCharacter, "id" | "slot">>
  ) {
    setExtraCharacters((prev) =>
      prev.map((character) =>
        character.id === id ? { ...character, ...patch } : character
      )
    )
  }

  async function persistPortrait(id: string, dataUri: string): Promise<void> {
    await persistDataUriAndApply({
      activeThreadId,
      dataUri,
      isThreadsHydrated,
      onPersisted: (url) => updateExtraCharacter(id, { imageUrl: url }),
      prefix: "extra-character",
    })
  }

  /** Stops a sheet that is still generating for `slot`, so its result cannot land after the portrait changed. */
  function cancelSheet(slot: number): Promise<void> {
    return queryClient.cancelQueries({
      exact: true,
      queryKey: castingQueryKeys.characterSheet(activeThreadId, slot),
    })
  }

  /** Forgets the sheet for `slot`; a portrait that is still present then generates a fresh one. */
  function discardSheet(slot: number) {
    queryClient.removeQueries({
      exact: true,
      queryKey: castingQueryKeys.characterSheet(activeThreadId, slot),
    })
    setCharacterSheetsRecord((prev) => {
      if (!(slot in prev)) return prev
      const next = { ...prev }
      delete next[slot]
      return next
    })
  }

  /** Adds one character per image file into the lowest free cast slots, up to {@link MAX_EXTRA_CHARACTERS}. */
  async function addExtraCharacters(files: readonly File[]): Promise<void> {
    const remainingSlots = MAX_EXTRA_CHARACTERS - extraCharacters.length
    const imageFiles = files
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, Math.max(0, remainingSlots))
    if (imageFiles.length === 0) return

    const added = await Promise.all(
      imageFiles.map(async (file) => ({
        dataUri: await readFileAsDataUri(file),
        fileName: file.name,
        id: crypto.randomUUID(),
      }))
    )
    if (!isCurrentThread()) return

    setExtraCharacters((prev) => {
      const takenSlots = new Set(prev.map((character) => character.slot))
      const freeSlots = Array.from(
        { length: MAX_EXTRA_CHARACTERS },
        (_, index) => FIRST_EXTRA_CHARACTER_SLOT + index
      ).filter((slot) => !takenSlots.has(slot))

      const created = added
        .slice(0, freeSlots.length)
        .map((item, index): ExtraCharacter => ({
          fileName: item.fileName,
          id: item.id,
          imageUrl: item.dataUri,
          label: deriveLabelFromFileName(item.fileName),
          slot: freeSlots[index]!,
        }))

      return [...prev, ...created].toSorted((a, b) => a.slot - b.slot)
    })

    requestCanvasFocus({ reason: "auto", stepId: "reference" })

    await Promise.all(
      added.map(({ dataUri, id }) => persistPortrait(id, dataUri))
    )
  }

  /** Swaps a character's portrait and regenerates its sheet, keeping its name and slot. */
  async function replaceExtraCharacter(id: string, file: File): Promise<void> {
    if (!file.type.startsWith("image/")) return
    const target = extraCharacters.find((character) => character.id === id)
    if (!target) return

    const dataUri = await readFileAsDataUri(file)
    await cancelSheet(target.slot)
    if (!isCurrentThread()) return

    discardSheet(target.slot)
    updateExtraCharacter(id, { fileName: file.name, imageUrl: dataUri })

    await persistPortrait(id, dataUri)
  }

  /** Removes a character along with its sheet, voice, and any in-flight wardrobe analysis. */
  async function removeExtraCharacter(id: string): Promise<void> {
    const target = extraCharacters.find((character) => character.id === id)
    if (!target) return

    wardrobeAnalysis.cancelWardrobeAnalysis(id)
    await cancelSheet(target.slot)
    if (!isCurrentThread()) return

    discardSheet(target.slot)
    discardCharacterVoices((slot) => slot === target.slot)
    discardCharacterVideoSheets((slot) => slot === target.slot)
    setExtraCharacters((prev) =>
      prev.filter((character) => character.id !== id)
    )
  }

  /** Renames a character. Its existing sheet is kept, since the name is not drawn on it. */
  function renameExtraCharacter(id: string, label: string) {
    updateExtraCharacter(id, {
      label: label.slice(0, EXTRA_CHARACTER_LABEL_MAX_LENGTH),
    })
  }

  /**
   * Adds up to {@link MAX_WARDROBE_IMAGES} wardrobe reference images, analyzes
   * them to prefill the character's wardrobe note, and regenerates its sheet
   * once analysis finishes.
   */
  async function addExtraCharacterWardrobeImages(
    id: string,
    files: readonly File[]
  ): Promise<void> {
    const target = extraCharacters.find((character) => character.id === id)
    if (!target) return

    const existingImages = target.wardrobeImages ?? []
    const dataUris = await readWardrobeImageFiles(files, existingImages.length)
    if (dataUris.length === 0) return

    await cancelSheet(target.slot)
    if (!isCurrentThread()) return

    const nextImages = [...existingImages, ...dataUris].slice(
      0,
      MAX_WARDROBE_IMAGES
    )

    // Start wardrobe analysis before discarding the sheet so
    // `useCharacterSheetsQueries` waits for the prefilled note and only renders
    // the updated sheet once.
    void wardrobeAnalysis.analyzeWardrobe({
      images: nextImages,
      key: id,
      onComplete: (description) => {
        if (description) {
          updateExtraCharacter(id, { wardrobeNotes: description })
        }
      },
      threadId: activeThreadId,
    })

    discardSheet(target.slot)
    updateExtraCharacter(id, { wardrobeImages: nextImages })

    await Promise.all(
      dataUris.map((dataUri) =>
        persistDataUriAndApply({
          activeThreadId,
          dataUri,
          isThreadsHydrated,
          onPersisted: (url) =>
            setExtraCharacters((prev) =>
              prev.map((character) =>
                character.id === id && character.wardrobeImages
                  ? {
                      ...character,
                      wardrobeImages: replaceFirstMediaMatch(
                        character.wardrobeImages,
                        dataUri,
                        url
                      ),
                    }
                  : character
              )
            ),
          prefix: "extra-wardrobe",
        })
      )
    )
  }

  /** Removes one wardrobe reference image from an additional character and regenerates its sheet. */
  async function removeExtraCharacterWardrobeImage(
    id: string,
    imageIndex: number
  ): Promise<void> {
    const target = extraCharacters.find((character) => character.id === id)
    if (!target) return

    wardrobeAnalysis.cancelWardrobeAnalysis(id)
    await cancelSheet(target.slot)
    if (!isCurrentThread()) return

    discardSheet(target.slot)
    setExtraCharacters((prev) =>
      prev.map((character) => {
        if (character.id !== id) return character
        const nextImages = (character.wardrobeImages ?? []).filter(
          (_, index) => index !== imageIndex
        )
        return {
          ...character,
          wardrobeImages: nextImages.length > 0 ? nextImages : undefined,
        }
      })
    )
  }

  /** Updates an additional character's wardrobe text note without regenerating on each keystroke. */
  function setExtraCharacterWardrobeNotes(id: string, notes: string) {
    wardrobeAnalysis.cancelWardrobeAnalysis(id)
    const trimmedSlice = notes.slice(0, WARDROBE_NOTES_MAX_LENGTH)
    updateExtraCharacter(id, {
      wardrobeNotes: trimmedSlice || undefined,
    })
  }

  /** Regenerates an additional character's sheet to apply updated wardrobe notes. */
  async function applyExtraCharacterWardrobe(id: string): Promise<void> {
    const target = extraCharacters.find((character) => character.id === id)
    if (!target) return

    await cancelSheet(target.slot)
    if (!isCurrentThread()) return

    discardSheet(target.slot)
  }

  return {
    addExtraCharacterWardrobeImages,
    addExtraCharacters,
    applyExtraCharacterWardrobe,
    extraCharacters,
    removeExtraCharacter,
    removeExtraCharacterWardrobeImage,
    renameExtraCharacter,
    replaceExtraCharacter,
    setExtraCharacterWardrobeNotes,
  }
}

function deriveLabelFromFileName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim()
    .slice(0, EXTRA_CHARACTER_LABEL_MAX_LENGTH)
    .trim()
}
