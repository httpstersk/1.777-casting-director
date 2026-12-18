"use client"

import { getDefaultStore, useAtom, useAtomValue } from "jotai"

import {
  activeThreadIdAtom,
  isThreadsHydratedAtom,
  propSheetsAtom,
} from "@/lib/atoms"
import { MAX_PROP_SHEETS } from "@/lib/pipeline/constants"
import type { PropSheet } from "@/lib/pipeline/types"
import { persistDataUriAndApply } from "@/lib/runs"
import { readFileAsDataUri } from "@/lib/utils"

/**
 * Manages Step 02 · Props: uploading one or many labeled character/scene prop
 * images, persisting them to `public/generated/<threadId>/01-uploads/`, and
 * toggling which props are included in Casting, Character Sheets, Previz, and Bursts.
 */
export function usePropSheets() {
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const isThreadsHydrated = useAtomValue(isThreadsHydratedAtom)
  const [propSheets, setPropSheets] = useAtom(propSheetsAtom)
  const isCurrentThread = () =>
    getDefaultStore().get(activeThreadIdAtom) === activeThreadId

  function updatePropSheet(id: string, patch: Partial<Omit<PropSheet, "id">>) {
    setPropSheets((prev) =>
      prev.map((sheet) => (sheet.id === id ? { ...sheet, ...patch } : sheet))
    )
  }

  async function persistPropImage(id: string, dataUri: string): Promise<void> {
    await persistDataUriAndApply({
      activeThreadId,
      dataUri,
      isThreadsHydrated,
      onPersisted: (url) => updatePropSheet(id, { imageUrl: url }),
      prefix: "prop-sheet",
    })
  }

  /** Adds one prop node per image file, up to {@link MAX_PROP_SHEETS} in total. */
  async function addPropSheets(files: readonly File[]): Promise<void> {
    const remainingSlots = MAX_PROP_SHEETS - propSheets.length
    const imageFiles = files
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, Math.max(0, remainingSlots))
    if (imageFiles.length === 0) return

    const added = await Promise.all(
      imageFiles.map(async (file) => ({
        dataUri: await readFileAsDataUri(file),
        sheet: {
          fileName: file.name,
          id: crypto.randomUUID(),
          isIncluded: true,
          label: deriveLabelFromFileName(file.name),
        },
      }))
    )
    if (!isCurrentThread()) return

    setPropSheets((prev) =>
      [
        ...prev,
        ...added.map(({ dataUri, sheet }) => ({
          ...sheet,
          imageUrl: dataUri,
        })),
      ].slice(0, MAX_PROP_SHEETS)
    )

    await Promise.all(
      added.map(({ dataUri, sheet }) => persistPropImage(sheet.id, dataUri))
    )
  }

  /** Replaces the image of an existing prop node while keeping its label. */
  async function replacePropSheet(id: string, file: File): Promise<void> {
    if (!file.type.startsWith("image/")) return
    const dataUri = await readFileAsDataUri(file)
    if (!isCurrentThread()) return
    updatePropSheet(id, { fileName: file.name, imageUrl: dataUri })
    await persistPropImage(id, dataUri)
  }

  function removePropSheet(id: string) {
    setPropSheets((prev) => prev.filter((sheet) => sheet.id !== id))
  }

  function renamePropSheet(id: string, label: string) {
    updatePropSheet(id, { label })
  }

  function togglePropSheetIncluded(id: string) {
    setPropSheets((prev) =>
      prev.map((sheet) =>
        sheet.id === id ? { ...sheet, isIncluded: !sheet.isIncluded } : sheet
      )
    )
  }

  return {
    addPropSheets,
    propSheets,
    removePropSheet,
    renamePropSheet,
    replacePropSheet,
    togglePropSheetIncluded,
  }
}

function deriveLabelFromFileName(fileName: string): string {
  const baseName = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim()
  return baseName.slice(0, 60) || "Prop"
}
