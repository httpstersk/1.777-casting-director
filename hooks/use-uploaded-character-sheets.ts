"use client"

import { getDefaultStore } from "jotai"

import { persistUploadedMedia } from "@/lib/api"
import {
  activeThreadIdAtom,
  isThreadsHydratedAtom,
  requestCanvasFocusAtom,
  uploadedCharacterSheetsAtom,
} from "@/lib/atoms"
import {
  EXTRA_CHARACTER_LABEL_MAX_LENGTH,
  FIRST_UPLOADED_SHEET_SLOT,
  MAX_UPLOAD_BYTES,
  MAX_UPLOADED_SHEETS,
  MediaCategory,
} from "@/lib/pipeline/constants"
import type { UploadedCharacterSheet } from "@/lib/pipeline/types"
import { writeThreadField } from "@/lib/runs"
import { readFileAsDataUri } from "@/lib/utils"

import { discardCharacterVoices } from "./use-character-voices"
import { discardCharacterVideoSheets } from "./use-video-sheets"

const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
])

/**
 * Manages user-uploaded character sheets in Step 03 · Sheets: uploading one or
 * many 16:9 character sheet images directly (skipping Reference and Casting),
 * persisting them to `public/generated/<threadId>/01-uploads/`, and allowing
 * rename, image swap, and removal.
 *
 * Each uploaded sheet holds a reserved cast slot (`16`–`21`), so it never
 * collides with casting variants (`1`–`10`) or extra characters (`11`–`15`)
 * and automatically integrates with voices, Previz, Bursts, and Director.
 */
export function useUploadedCharacterSheets() {
  const store = getDefaultStore()

  async function persistSheetImage(
    threadId: string,
    isHydrated: boolean,
    sheetId: string,
    dataUri: string
  ): Promise<void> {
    if (!isHydrated) return
    try {
      const { url } = await persistUploadedMedia({
        category: MediaCategory.Uploads,
        dataUri,
        prefix: "character-sheet",
        threadId,
      })
      writeThreadField(threadId, "uploadedCharacterSheets", (prev) =>
        prev.map((sheet) =>
          sheet.id === sheetId && sheet.sheetImageUrl === dataUri
            ? { ...sheet, sheetImageUrl: url }
            : sheet
        )
      )
    } catch {
      // Keep the in-memory data URI in place if local filesystem persistence fails.
    }
  }

  /**
   * Adds one uploaded character sheet per valid image file into the lowest free
   * slots (`16`–`21`), up to {@link MAX_UPLOADED_SHEETS}. Returns a validation
   * error message if no valid files could be accepted, or `null`.
   */
  async function addUploadedCharacterSheets(
    files: readonly File[]
  ): Promise<string | null> {
    if (files.length === 0) return null

    const threadId = store.get(activeThreadIdAtom)
    const isHydrated = store.get(isThreadsHydratedAtom)
    const remainingSlots =
      MAX_UPLOADED_SHEETS - store.get(uploadedCharacterSheetsAtom).length
    if (remainingSlots <= 0) {
      return `At most ${MAX_UPLOADED_SHEETS} uploaded character sheets per thread.`
    }

    const supportedFiles = files.filter((file) =>
      SUPPORTED_IMAGE_MIME_TYPES.has(file.type)
    )
    if (supportedFiles.length === 0) {
      return "Use a JPG, PNG, or WebP image for your character sheet."
    }

    const sizedFiles = supportedFiles.filter(
      (file) => file.size <= MAX_UPLOAD_BYTES
    )
    if (sizedFiles.length === 0) {
      return "Character sheet images must be 25 MB or smaller."
    }

    const accepted = sizedFiles.slice(0, remainingSlots)

    const added = await Promise.all(
      accepted.map(async (file) => ({
        dataUri: await readFileAsDataUri(file),
        fileName: file.name,
        id: crypto.randomUUID(),
      }))
    )
    if (store.get(activeThreadIdAtom) !== threadId) return null

    store.set(uploadedCharacterSheetsAtom, (prev) => {
      const takenSlots = new Set(prev.map((sheet) => sheet.slot))
      const freeSlots = Array.from(
        { length: MAX_UPLOADED_SHEETS },
        (_, index) => FIRST_UPLOADED_SHEET_SLOT + index
      ).filter((slot) => !takenSlots.has(slot))

      const created = added
        .slice(0, freeSlots.length)
        .map((item, index): UploadedCharacterSheet => ({
          fileName: item.fileName,
          id: item.id,
          label: deriveLabelFromFileName(item.fileName),
          sheetImageUrl: item.dataUri,
          slot: freeSlots[index]!,
        }))

      return [...prev, ...created].toSorted((a, b) => a.slot - b.slot)
    })

    store.set(requestCanvasFocusAtom, { reason: "auto", stepId: "sheets" })

    await Promise.all(
      added.map(({ dataUri, id }) =>
        persistSheetImage(threadId, isHydrated, id, dataUri)
      )
    )
    return null
  }

  /** Swaps the image of an uploaded character sheet, keeping its name, slot, and voice. */
  async function replaceUploadedCharacterSheet(
    slot: number,
    file: File
  ): Promise<string | null> {
    if (!SUPPORTED_IMAGE_MIME_TYPES.has(file.type)) {
      return "Use a JPG, PNG, or WebP image for your character sheet."
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return "Character sheet images must be 25 MB or smaller."
    }

    const threadId = store.get(activeThreadIdAtom)
    const isHydrated = store.get(isThreadsHydratedAtom)
    const target = store
      .get(uploadedCharacterSheetsAtom)
      .find((sheet) => sheet.slot === slot)
    if (!target) return null

    const dataUri = await readFileAsDataUri(file)
    if (store.get(activeThreadIdAtom) !== threadId) return null

    store.set(uploadedCharacterSheetsAtom, (prev) =>
      prev.map((sheet) =>
        sheet.id === target.id
          ? { ...sheet, fileName: file.name, sheetImageUrl: dataUri }
          : sheet
      )
    )

    await persistSheetImage(threadId, isHydrated, target.id, dataUri)
    return null
  }

  /** Removes an uploaded character sheet and any voice attached to its slot. */
  function removeUploadedCharacterSheet(slot: number): void {
    const target = store
      .get(uploadedCharacterSheetsAtom)
      .find((sheet) => sheet.slot === slot)
    if (!target) return

    discardCharacterVoices((candidate) => candidate === slot)
    discardCharacterVideoSheets((candidate) => candidate === slot)
    store.set(uploadedCharacterSheetsAtom, (prev) =>
      prev.filter((sheet) => sheet.slot !== slot)
    )
  }

  /** Updates the character name of an uploaded sheet. */
  function renameUploadedCharacterSheet(slot: number, label: string): void {
    const nextLabel = label.slice(0, EXTRA_CHARACTER_LABEL_MAX_LENGTH)
    store.set(uploadedCharacterSheetsAtom, (prev) =>
      prev.map((sheet) =>
        sheet.slot === slot ? { ...sheet, label: nextLabel } : sheet
      )
    )
  }

  return {
    addUploadedCharacterSheets,
    removeUploadedCharacterSheet,
    renameUploadedCharacterSheet,
    replaceUploadedCharacterSheet,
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
