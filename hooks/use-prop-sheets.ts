"use client"

import { useAtom, useAtomValue } from "jotai"
import { useCallback } from "react"

import { persistUploadedMedia } from "@/lib/api"
import {
  activeThreadIdAtom,
  isThreadsHydratedAtom,
  propSheetsAtom,
} from "@/lib/atoms"
import { MAX_PROP_SHEETS } from "@/lib/pipeline/constants"
import type { PropSheet } from "@/lib/pipeline/types"
import { readFileAsDataUri } from "@/lib/utils"

/**
 * Manages Step 05 · Props: uploading one or many labeled prop sheet images,
 * persisting them to `public/generated/<threadId>/01-uploads/`, and toggling
 * which props are passed to the Burst Shooting Director.
 */
export function usePropSheets() {
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const isThreadsHydrated = useAtomValue(isThreadsHydratedAtom)
  const [propSheets, setPropSheets] = useAtom(propSheetsAtom)

  const updatePropSheet = useCallback(
    (id: string, patch: Partial<Omit<PropSheet, "id">>) => {
      setPropSheets((prev) =>
        prev.map((sheet) => (sheet.id === id ? { ...sheet, ...patch } : sheet))
      )
    },
    [setPropSheets]
  )

  const persistPropImage = useCallback(
    async (id: string, dataUri: string): Promise<void> => {
      // Before hydration the thread ID is a placeholder; keep the data URI in memory.
      if (!isThreadsHydrated) return
      try {
        const { url } = await persistUploadedMedia({
          category: "01-uploads",
          dataUri,
          prefix: "prop-sheet",
          threadId: activeThreadId,
        })
        updatePropSheet(id, { imageUrl: url })
      } catch {
        // Retain dataUri in memory if local upload persistence fails
      }
    },
    [activeThreadId, isThreadsHydrated, updatePropSheet]
  )

  /** Adds one prop node per image file, up to {@link MAX_PROP_SHEETS} in total. */
  const addPropSheets = useCallback(
    async (files: readonly File[]): Promise<void> => {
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
    },
    [persistPropImage, propSheets.length, setPropSheets]
  )

  /** Replaces the image of an existing prop node while keeping its label. */
  const replacePropSheet = useCallback(
    async (id: string, file: File): Promise<void> => {
      if (!file.type.startsWith("image/")) return
      const dataUri = await readFileAsDataUri(file)
      updatePropSheet(id, { fileName: file.name, imageUrl: dataUri })
      await persistPropImage(id, dataUri)
    },
    [persistPropImage, updatePropSheet]
  )

  const removePropSheet = useCallback(
    (id: string) => {
      setPropSheets((prev) => prev.filter((sheet) => sheet.id !== id))
    },
    [setPropSheets]
  )

  const renamePropSheet = useCallback(
    (id: string, label: string) => updatePropSheet(id, { label }),
    [updatePropSheet]
  )

  const togglePropSheetIncluded = useCallback(
    (id: string) => {
      setPropSheets((prev) =>
        prev.map((sheet) =>
          sheet.id === id ? { ...sheet, isIncluded: !sheet.isIncluded } : sheet
        )
      )
    },
    [setPropSheets]
  )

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
