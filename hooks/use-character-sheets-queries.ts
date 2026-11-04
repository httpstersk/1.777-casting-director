"use client"

import { useQueries, useQueryClient } from "@tanstack/react-query"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { useCallback, useEffect, useMemo } from "react"

import { castingQueryKeys, characterSheetQueryOptions } from "@/lib/api"
import {
  activeThreadIdAtom,
  castingRunAtom,
  type CharacterSheetsProgress,
  characterSheetsRecordAtom,
  characterSheetsStateMapAtom,
  requestCanvasFocusAtom,
  selectedVariantNumbersAtom,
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

function areSheetMapsEqual(
  a: Record<number, CharacterSheetStateEntry>,
  b: Record<number, CharacterSheetStateEntry>
): boolean {
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false

  for (const key of aKeys) {
    const num = Number(key)
    const itemA = a[num]
    const itemB = b[num]
    if (!itemA || !itemB) return false
    if (
      itemA.status !== itemB.status ||
      itemA.sheetImageUrl !== itemB.sheetImageUrl ||
      itemA.error !== itemB.error ||
      itemA.label !== itemB.label
    ) {
      return false
    }
  }
  return true
}

/**
 * Custom hook managing Step 2 (Variant selection) and Step 3 (Background
 * GPT Image 2.5 Sunburst Three-Panel Body Composite character sheet queries)
 * scoped to the active thread ID, persisting completed sheets into Jotai & IndexedDB.
 */
export function useCharacterSheetsQueries() {
  const queryClient = useQueryClient()
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const [characterSheetsRecord, setCharacterSheetsRecord] = useAtom(
    characterSheetsRecordAtom
  )
  const setCharacterSheetsStateMap = useSetAtom(characterSheetsStateMapAtom)
  const [selectedVariantNumbers, setSelectedVariantNumbers] = useAtom(
    selectedVariantNumbersAtom
  )
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const handleSheetResolved = useCallback(
    (sheet: CharacterSheetResult) => {
      setCharacterSheetsRecord((prev) => ({
        ...prev,
        [sheet.variantNumber]: sheet,
      }))
    },
    [setCharacterSheetsRecord]
  )

  const selectedNumbersSet = useMemo(
    () => new Set(selectedVariantNumbers),
    [selectedVariantNumbers]
  )
  const selectedVariants = useMemo(
    () => selectActiveVariants(castingRun, selectedNumbersSet),
    [castingRun, selectedNumbersSet]
  )
  const allVariants = useMemo(() => castingRun?.variants ?? [], [castingRun])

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
        variant.status === "ready" &&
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

  const toggleVariantSelection = useCallback(
    (variant: FaceVariantResultItem): void => {
      if (variant.status !== "ready" || !variant.imageUrl) return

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
    },
    [
      activeThreadId,
      characterSheetsRecord,
      handleSheetResolved,
      queryClient,
      selectedNumbersSet,
      setSelectedVariantNumbers,
    ]
  )

  const confirmCastAndProceedToScene = useCallback((): void => {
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
    requestCanvasFocus({ reason: "user", stepId: "scene" })
  }, [
    activeThreadId,
    characterSheetsRecord,
    handleSheetResolved,
    queryClient,
    requestCanvasFocus,
    selectedVariants,
  ])

  const retryCharacterSheet = useCallback(
    (variantNumber: number): void => {
      const variant = allVariants.find(
        (item) => item.variantNumber === variantNumber
      )
      if (!variant) return

      void queryClient.refetchQueries({
        exact: true,
        queryKey: castingQueryKeys.characterSheet(
          activeThreadId,
          variantNumber
        ),
      })
    },
    [activeThreadId, allVariants, queryClient]
  )

  const ensureAllSelectedSheetsReady = useCallback(async (): Promise<
    CharacterSheetResult[]
  > => {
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
  }, [
    activeThreadId,
    characterSheetsRecord,
    handleSheetResolved,
    queryClient,
    selectedVariants,
  ])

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
