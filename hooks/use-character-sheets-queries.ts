"use client"

import { useQueries, useQueryClient } from "@tanstack/react-query"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { useEffect } from "react"

import { castingQueryKeys, characterSheetQueryOptions } from "@/lib/api"
import {
  activeThreadIdAtom,
  castingRunAtom,
  type CharacterSheetsProgress,
  characterSheetsRecordAtom,
  characterSheetsStateMapAtom,
  extraCharactersAtom,
  requestCanvasFocusAtom,
  selectedVariantNumbersAtom,
  uploadedCharacterSheetsAtom,
  wardrobeAnalyzingKeysAtom,
} from "@/lib/atoms"
import { resolveCharacterLabel } from "@/lib/pipeline/constants"
import type {
  CharacterSheetResult,
  CharacterSheetStateEntry,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"
import { writeThreadField } from "@/lib/runs"
import {
  buildCharacterSheetStateEntry,
  buildExtraCharacterVariant,
  computeCharacterSheetsProgress,
  selectActiveVariants,
} from "@/lib/utils"

function areSheetMapsEqual(
  a: Record<number, CharacterSheetStateEntry>,
  b: Record<number, CharacterSheetStateEntry>
): boolean {
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false

  return aKeys.every((key) => {
    const itemA = a[Number(key)]
    const itemB = b[Number(key)]
    return Boolean(
      itemA &&
      itemB &&
      itemA.status === itemB.status &&
      itemA.sheetImageUrl === itemB.sheetImageUrl &&
      itemA.error === itemB.error &&
      itemA.label === itemB.label
    )
  })
}

/**
 * Custom hook managing Step 2 (Variant selection) and Step 3 (Background
 * GPT Image 2.6 Sunburst Three-Panel Body Composite character sheet queries)
 * scoped to the active thread ID, persisting completed sheets into Jotai & IndexedDB.
 *
 * Additional characters join the main character's selected variants as ready
 * variants of their own, so their sheets generate, retry, and feed Bursts and
 * Director through the same queries.
 */
export function useCharacterSheetsQueries() {
  const queryClient = useQueryClient()
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const characterSheetsRecord = useAtomValue(characterSheetsRecordAtom)
  const setCharacterSheetsStateMap = useSetAtom(characterSheetsStateMapAtom)
  const extraCharacters = useAtomValue(extraCharactersAtom)
  const uploadedCharacterSheets = useAtomValue(uploadedCharacterSheetsAtom)
  const wardrobeAnalyzingKeys = useAtomValue(wardrobeAnalyzingKeysAtom)
  const [selectedVariantNumbers, setSelectedVariantNumbers] = useAtom(
    selectedVariantNumbersAtom
  )
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  function handleSheetResolved(sheet: CharacterSheetResult) {
    // A removed query means the sheet was discarded while it generated
    // (thread reset or deleted, portrait swapped, cast replaced): since the
    // fetch no longer aborts on thread switch, drop its late result here.
    if (
      !queryClient.getQueryState(
        castingQueryKeys.characterSheet(activeThreadId, sheet.variantNumber)
      )
    ) {
      return
    }
    writeThreadField(activeThreadId, "characterSheets", (prev) => ({
      ...prev,
      [sheet.variantNumber]: sheet,
    }))
  }

  const extraVariants = extraCharacters.map(buildExtraCharacterVariant)
  const extraWardrobeBySlot = new Map(
    extraCharacters.map((character) => [
      character.slot,
      character.wardrobeImages,
    ])
  )
  const analyzingExtraSlots = new Set(
    extraCharacters
      .filter((character) => Boolean(wardrobeAnalyzingKeys[character.id]))
      .map((character) => character.slot)
  )
  function getWardrobeImageUrls(
    variantNumber: number
  ): readonly string[] | undefined {
    return extraWardrobeBySlot.has(variantNumber)
      ? extraWardrobeBySlot.get(variantNumber)
      : castingRun?.wardrobeImages
  }
  const selectedNumbersSet = new Set([
    ...selectedVariantNumbers,
    ...extraVariants.map((variant) => variant.variantNumber),
  ])
  const selectedVariants = [
    ...selectActiveVariants(castingRun, selectedNumbersSet),
    ...extraVariants,
  ]
  const allVariants = [...(castingRun?.variants ?? []), ...extraVariants]

  const sheetQueries = useQueries({
    queries: allVariants.map((variant) => ({
      ...characterSheetQueryOptions(
        activeThreadId,
        variant,
        characterSheetsRecord[variant.variantNumber],
        handleSheetResolved,
        getWardrobeImageUrls(variant.variantNumber)
      ),
      enabled:
        selectedNumbersSet.has(variant.variantNumber) &&
        !analyzingExtraSlots.has(variant.variantNumber) &&
        variant.status === "ready" &&
        Boolean(variant.imageUrl),
    })),
  })

  const characterSheetsMap: Record<number, CharacterSheetStateEntry> = {
    ...Object.fromEntries(
      allVariants.flatMap(
        (variant, index): [number, CharacterSheetStateEntry][] => {
          const queryResult = sheetQueries[index]
          if (!queryResult) return []

          return [
            [
              variant.variantNumber,
              buildCharacterSheetStateEntry({
                cachedSheet: characterSheetsRecord[variant.variantNumber],
                error: queryResult.error,
                isError: queryResult.isError,
                isFetching: queryResult.isFetching,
                isSelected: selectedNumbersSet.has(variant.variantNumber),
                queryData: queryResult.data,
                status: queryResult.status,
                variant,
              }),
            ],
          ]
        }
      )
    ),
    ...Object.fromEntries(
      uploadedCharacterSheets.map(
        (sheet): [number, CharacterSheetStateEntry] => [
          sheet.slot,
          {
            label: resolveCharacterLabel(sheet.slot, sheet.label),
            sheetImageUrl: sheet.sheetImageUrl,
            status: "ready",
            variantNumber: sheet.slot,
          },
        ]
      )
    ),
  }

  // Sync with the jotai store (an external system outside this render tree) so
  // canvas tiles can subscribe per variantNumber without re-rendering this whole
  // hook's consumer. `characterSheetsMap` is rebuilt fresh every render from
  // `useQueries` data that has no stable reference, so this intentionally has no
  // dependency array; `areSheetMapsEqual` is what prevents a write-render loop.
  useEffect(() => {
    setCharacterSheetsStateMap((prev) =>
      areSheetMapsEqual(prev, characterSheetsMap) ? prev : characterSheetsMap
    )
  })

  const uploadedSheetEntries: CharacterSheetStateEntry[] =
    uploadedCharacterSheets.map((sheet) => ({
      label: resolveCharacterLabel(sheet.slot, sheet.label),
      sheetImageUrl: sheet.sheetImageUrl,
      status: "ready",
      variantNumber: sheet.slot,
    }))

  const selectedCharacterSheets: CharacterSheetStateEntry[] = [
    ...selectedVariants.map(
      (variant) =>
        characterSheetsMap[variant.variantNumber] ?? {
          label: variant.label,
          status: "idle" as const,
          variantNumber: variant.variantNumber,
        }
    ),
    ...uploadedSheetEntries,
  ]

  const selectedCastCount =
    selectedVariants.length + uploadedCharacterSheets.length

  const characterSheetsProgress: CharacterSheetsProgress =
    computeCharacterSheetsProgress(selectedCharacterSheets)

  function toggleVariantSelection(variant: FaceVariantResultItem): void {
    if (variant.status !== "ready" || !variant.imageUrl) return

    if (selectedNumbersSet.has(variant.variantNumber)) {
      setSelectedVariantNumbers((prev) =>
        prev.filter((num) => num !== variant.variantNumber)
      )
      return
    }

    setSelectedVariantNumbers((prev) =>
      [...prev, variant.variantNumber].toSorted((a, b) => a - b)
    )
    void queryClient.prefetchQuery(
      characterSheetQueryOptions(
        activeThreadId,
        variant,
        characterSheetsRecord[variant.variantNumber],
        handleSheetResolved,
        getWardrobeImageUrls(variant.variantNumber)
      )
    )
  }

  function confirmCastAndProceedToScene(): void {
    if (selectedCastCount === 0) return

    for (const variant of selectedVariants) {
      void queryClient.prefetchQuery(
        characterSheetQueryOptions(
          activeThreadId,
          variant,
          characterSheetsRecord[variant.variantNumber],
          handleSheetResolved,
          getWardrobeImageUrls(variant.variantNumber)
        )
      )
    }
    requestCanvasFocus({ reason: "user", stepId: "scene" })
  }

  function retryCharacterSheet(variantNumber: number): void {
    const variant = allVariants.find(
      (item) => item.variantNumber === variantNumber
    )
    if (!variant) return

    void queryClient.refetchQueries({
      exact: true,
      queryKey: castingQueryKeys.characterSheet(activeThreadId, variantNumber),
    })
  }

  async function ensureAllSelectedSheetsReady(): Promise<
    CharacterSheetResult[]
  > {
    const generated = await Promise.all(
      selectedVariants.map(async (variant) => {
        const sheet = await queryClient.ensureQueryData(
          characterSheetQueryOptions(
            activeThreadId,
            variant,
            characterSheetsRecord[variant.variantNumber],
            handleSheetResolved,
            getWardrobeImageUrls(variant.variantNumber)
          )
        )
        // An additional character may have been renamed since its sheet was made.
        return { ...sheet, label: variant.label }
      })
    )
    const uploaded: CharacterSheetResult[] = uploadedCharacterSheets.map(
      (sheet) => ({
        label: resolveCharacterLabel(sheet.slot, sheet.label),
        prompt: "",
        sheetImageUrl: sheet.sheetImageUrl,
        variantNumber: sheet.slot,
      })
    )
    return [...generated, ...uploaded]
  }

  return {
    characterSheetsMap,
    characterSheetsProgress,
    confirmCastAndProceedToScene,
    ensureAllSelectedSheetsReady,
    retryCharacterSheet,
    selectedCastCount,
    selectedCharacterSheets,
    selectedVariantNumbers,
    selectedVariants,
    toggleVariantSelection,
  }
}
