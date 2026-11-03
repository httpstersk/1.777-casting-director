"use client"

import { useQueries, useQueryClient } from "@tanstack/react-query"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { useCallback } from "react"

import { castingQueryKeys, characterSheetQueryOptions } from "@/lib/api"
import {
  activeThreadIdAtom,
  castingResultAtom,
  type CharacterSheetsProgress,
  characterSheetsRecordAtom,
  selectedVariantNumbersAtom,
  workflowStageAtom,
} from "@/lib/atoms"
import type {
  CharacterSheetResult,
  CharacterSheetStateEntry,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"
import {
  buildCharacterSheetStateEntry,
  computeCharacterSheetsProgress,
  selectActiveVariants,
} from "@/lib/utils"

/**
 * Custom hook managing Step 3 (Variant selection) and Step 5 (Background
 * GPT Image 2.5 Sunburst Three-Panel Body Composite character sheet queries)
 * scoped to the active thread ID, persisting completed sheets into Jotai & IndexedDB.
 */
export function useCharacterSheetsQueries() {
  const queryClient = useQueryClient()
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const castingResult = useAtomValue(castingResultAtom)
  const [characterSheetsRecord, setCharacterSheetsRecord] = useAtom(
    characterSheetsRecordAtom
  )
  const [selectedVariantNumbers, setSelectedVariantNumbers] = useAtom(
    selectedVariantNumbersAtom
  )
  const setWorkflowStage = useSetAtom(workflowStageAtom)

  const handleSheetResolved = useCallback(
    (sheet: CharacterSheetResult) => {
      setCharacterSheetsRecord((prev) => ({
        ...prev,
        [sheet.variantNumber]: sheet,
      }))
    },
    [setCharacterSheetsRecord]
  )

  const selectedNumbersSet = new Set(selectedVariantNumbers)
  const selectedVariants = selectActiveVariants(
    castingResult,
    selectedNumbersSet
  )
  const allVariants = castingResult?.variants ?? []

  const sheetQueries = useQueries({
    queries: allVariants.map((variant) => ({
      ...characterSheetQueryOptions(
        activeThreadId,
        variant,
        characterSheetsRecord[variant.variantNumber],
        handleSheetResolved
      ),
      enabled:
        selectedNumbersSet.has(variant.variantNumber) &&
        variant.success &&
        Boolean(variant.imageUrl),
    })),
  })

  const characterSheetsMap: Record<number, CharacterSheetStateEntry> = {}

  for (let index = 0; index < allVariants.length; index += 1) {
    const variant = allVariants[index]
    const queryResult = sheetQueries[index]
    if (!variant || !queryResult) continue

    characterSheetsMap[variant.variantNumber] = buildCharacterSheetStateEntry({
      cachedSheet: characterSheetsRecord[variant.variantNumber],
      error: queryResult.error,
      isError: queryResult.isError,
      isFetching: queryResult.isFetching,
      isSelected: selectedNumbersSet.has(variant.variantNumber),
      queryData: queryResult.data,
      status: queryResult.status,
      variant,
    })
  }

  const selectedCharacterSheets: CharacterSheetStateEntry[] =
    selectedVariants.map(
      (variant) =>
        characterSheetsMap[variant.variantNumber] ?? {
          label: variant.label,
          status: "idle",
          variantNumber: variant.variantNumber,
        }
    )

  const characterSheetsProgress: CharacterSheetsProgress =
    computeCharacterSheetsProgress(selectedCharacterSheets)

  function toggleVariantSelection(variant: FaceVariantResultItem): void {
    if (!variant.success || !variant.imageUrl) return

    if (selectedNumbersSet.has(variant.variantNumber)) {
      setSelectedVariantNumbers((prev) =>
        prev.filter((num) => num !== variant.variantNumber)
      )
      return
    }

    setSelectedVariantNumbers((prev) =>
      [...prev, variant.variantNumber].sort((a, b) => a - b)
    )
    void queryClient.prefetchQuery(
      characterSheetQueryOptions(
        activeThreadId,
        variant,
        characterSheetsRecord[variant.variantNumber],
        handleSheetResolved
      )
    )
  }

  function confirmCastAndProceedToScene(): void {
    if (selectedVariants.length === 0) return

    for (const variant of selectedVariants) {
      void queryClient.prefetchQuery(
        characterSheetQueryOptions(
          activeThreadId,
          variant,
          characterSheetsRecord[variant.variantNumber],
          handleSheetResolved
        )
      )
    }
    setWorkflowStage("scene")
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
    return Promise.all(
      selectedVariants.map((variant) =>
        queryClient.ensureQueryData(
          characterSheetQueryOptions(
            activeThreadId,
            variant,
            characterSheetsRecord[variant.variantNumber],
            handleSheetResolved
          )
        )
      )
    )
  }

  return {
    characterSheetsMap,
    characterSheetsProgress,
    confirmCastAndProceedToScene,
    ensureAllSelectedSheetsReady,
    retryCharacterSheet,
    selectedCharacterSheets,
    selectedVariantNumbers,
    selectedVariants,
    toggleVariantSelection,
  }
}
