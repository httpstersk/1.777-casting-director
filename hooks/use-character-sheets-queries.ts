"use client"

import { useQueries, useQueryClient } from "@tanstack/react-query"
import { useAtom, useAtomValue, useSetAtom } from "jotai"

import { characterSheetQueryOptions, castingQueryKeys } from "@/lib/api"
import {
  castingResultAtom,
  type CharacterSheetsProgress,
  selectedVariantNumbersAtom,
  workflowStageAtom,
} from "@/lib/atoms"
import type {
  CharacterSheetResult,
  CharacterSheetStateEntry,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"
import {
  computeCharacterSheetsProgress,
  selectActiveVariants,
} from "@/lib/utils"

/**
 * Custom hook managing Step 3 (Variant selection) and Step 5 (Background
 * GPT Image 2.5 Sunburst Three-Panel Body Composite character sheet queries)
 * using TanStack Query's `useQueries` and `queryClient.ensureQueryData`.
 */
export function useCharacterSheetsQueries() {
  const queryClient = useQueryClient()
  const castingResult = useAtomValue(castingResultAtom)
  const [selectedVariantNumbers, setSelectedVariantNumbers] = useAtom(
    selectedVariantNumbersAtom
  )
  const setWorkflowStage = useSetAtom(workflowStageAtom)

  const selectedNumbersSet = new Set(selectedVariantNumbers)
  const selectedVariants = selectActiveVariants(
    castingResult,
    selectedNumbersSet
  )
  const allVariants = castingResult?.variants ?? []

  const sheetQueries = useQueries({
    queries: allVariants.map((variant) => ({
      ...characterSheetQueryOptions(variant),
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

    if (queryResult.data) {
      characterSheetsMap[variant.variantNumber] = {
        label: queryResult.data.label,
        prompt: queryResult.data.prompt,
        sheetImageUrl: queryResult.data.sheetImageUrl,
        status: "ready",
        variantNumber: variant.variantNumber,
      }
    } else if (queryResult.isError) {
      characterSheetsMap[variant.variantNumber] = {
        error:
          queryResult.error instanceof Error
            ? queryResult.error.message
            : "Character sheet generation failed.",
        label: variant.label,
        status: "error",
        variantNumber: variant.variantNumber,
      }
    } else if (
      queryResult.isFetching ||
      (selectedNumbersSet.has(variant.variantNumber) &&
        queryResult.status === "pending")
    ) {
      characterSheetsMap[variant.variantNumber] = {
        label: variant.label,
        status: "pending",
        variantNumber: variant.variantNumber,
      }
    } else {
      characterSheetsMap[variant.variantNumber] = {
        label: variant.label,
        status: "idle",
        variantNumber: variant.variantNumber,
      }
    }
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

  /**
   * Step 3: Toggles selection of a character variant and immediately prefetches
   * its background GPT Image 2.5 Sunburst character sheet query when selected.
   */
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
    void queryClient.prefetchQuery(characterSheetQueryOptions(variant))
  }

  /**
   * Step 3 -> Step 4: Confirms the selected variants, prefetches any uncached
   * character sheets in the background, and advances to the Scene setup stage.
   */
  function confirmCastAndProceedToScene(): void {
    if (selectedVariants.length === 0) return

    for (const variant of selectedVariants) {
      void queryClient.prefetchQuery(characterSheetQueryOptions(variant))
    }
    setWorkflowStage("scene")
  }

  /**
   * Retries a failed background character sheet query for a specific variant.
   */
  function retryCharacterSheet(variantNumber: number): void {
    const variant = allVariants.find(
      (item) => item.variantNumber === variantNumber
    )
    if (!variant) return

    void queryClient.refetchQueries({
      exact: true,
      queryKey: castingQueryKeys.characterSheet(variantNumber),
    })
  }

  /**
   * Step 5 Synchronization: Ensures every selected variant has a resolved
   * GPT Image 2.5 Sunburst character sheet in the TanStack Query cache before
   * starting Seedance 2.5 burst video generation.
   */
  async function ensureAllSelectedSheetsReady(): Promise<
    CharacterSheetResult[]
  > {
    return Promise.all(
      selectedVariants.map((variant) =>
        queryClient.ensureQueryData(characterSheetQueryOptions(variant))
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
