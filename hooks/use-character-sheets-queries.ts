"use client"

import {
  type QueryClient,
  replaceEqualDeep,
  useQueries,
  useQueryClient,
} from "@tanstack/react-query"
import { getDefaultStore, useAtomValue, useSetAtom } from "jotai"
import { useEffect } from "react"

import {
  castingQueryKeys,
  characterSheetQueryOptions,
  type CharacterSheetReferenceImagesOption,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  castingRunAtom,
  characterSheetGenerationAttemptsAtom,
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
  CastingRun,
  CharacterSheetResult,
  CharacterSheetStateEntry,
  ExtraCharacter,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"
import { writeThreadField } from "@/lib/runs"
import {
  buildCharacterSheetStateEntry,
  buildExtraCharacterVariant,
  selectActiveVariants,
} from "@/lib/utils"

function buildSheetQueryOptionsForThread({
  castingRun,
  characterSheetsRecord,
  generationAttempt,
  extraCharacters,
  queryClient,
  threadId,
  variant,
}: {
  castingRun: CastingRun | null
  characterSheetsRecord: Record<number, CharacterSheetResult>
  generationAttempt: number
  extraCharacters: readonly ExtraCharacter[]
  queryClient: QueryClient
  threadId: string
  variant: FaceVariantResultItem
}) {
  const extraWardrobe = extraCharacters.find(
    (character) => character.slot === variant.variantNumber
  )
  const wardrobeImageUrls = extraWardrobe
    ? extraWardrobe.wardrobeImages
    : castingRun?.wardrobeImages
  const refs = castingRun?.referenceImages ?? []
  const referenceImages: CharacterSheetReferenceImagesOption | undefined =
    !extraWardrobe && refs.length > 1
      ? {
          mode: castingRun?.isDirectCast ? "direct" : "supplementary",
          urls: refs,
        }
      : undefined

  function handleSheetResolved(
    sheet: CharacterSheetResult,
    queryKey: ReturnType<typeof castingQueryKeys.characterSheet>
  ) {
    // A removed query means the sheet was discarded while it generated
    // (thread reset or deleted, portrait swapped, cast replaced): since the
    // fetch does not abort on thread switch, drop its late result here.
    if (!queryClient.getQueryState(queryKey)) {
      return
    }
    writeThreadField(threadId, "characterSheets", (prev) => ({
      ...prev,
      [sheet.variantNumber]: sheet,
    }))
  }

  return characterSheetQueryOptions(
    threadId,
    variant,
    characterSheetsRecord[variant.variantNumber],
    handleSheetResolved,
    wardrobeImageUrls,
    referenceImages,
    generationAttempt
  )
}

/**
 * Childless bridge owning the reactive `useQueries` subscriptions for Step 04
 * character sheets and syncing status entries into `characterSheetsStateMapAtom`
 * without re-rendering `CastingStudioRoot`.
 */
export function CharacterSheetsQueryBridge() {
  const queryClient = useQueryClient()
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const generationAttempts = useAtomValue(characterSheetGenerationAttemptsAtom)
  const characterSheetsRecord = useAtomValue(characterSheetsRecordAtom)
  const setCharacterSheetsStateMap = useSetAtom(characterSheetsStateMapAtom)
  const extraCharacters = useAtomValue(extraCharactersAtom)
  const uploadedCharacterSheets = useAtomValue(uploadedCharacterSheetsAtom)
  const wardrobeAnalyzingKeys = useAtomValue(wardrobeAnalyzingKeysAtom)
  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)

  const extraVariants = extraCharacters.map(buildExtraCharacterVariant)
  const analyzingExtraSlots = new Set(
    extraCharacters
      .filter((character) => Boolean(wardrobeAnalyzingKeys[character.id]))
      .map((character) => character.slot)
  )
  const selectedNumbersSet = new Set([
    ...selectedVariantNumbers,
    ...extraVariants.map((variant) => variant.variantNumber),
  ])
  const allVariants = [...(castingRun?.variants ?? []), ...extraVariants]

  const sheetQueries = useQueries({
    queries: allVariants.map((variant) => ({
      ...buildSheetQueryOptionsForThread({
        castingRun,
        characterSheetsRecord,
        generationAttempt:
          generationAttempts[activeThreadId]?.[variant.variantNumber] ?? 0,
        extraCharacters,
        queryClient,
        threadId: activeThreadId,
        variant,
      }),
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

  // Sync with the Jotai store so canvas tiles subscribe per variantNumber.
  // `characterSheetsMap` is rebuilt fresh each render from `useQueries`;
  // structural sharing retains each unchanged entry's reference.
  useEffect(() => {
    setCharacterSheetsStateMap((prev) =>
      replaceEqualDeep(prev, characterSheetsMap)
    )
  })

  return null
}

/**
 * Zero-subscription actions for Step 04 character sheet selection, retry, and
 * burst synchronization. Reads current studio state lazily from `getDefaultStore()`.
 */
export function useCharacterSheetsActions() {
  const queryClient = useQueryClient()
  const store = getDefaultStore()

  function readContext() {
    const threadId = store.get(activeThreadIdAtom)
    const castingRun = store.get(castingRunAtom)
    const characterSheetsRecord = store.get(characterSheetsRecordAtom)
    const generationAttempts = store.get(characterSheetGenerationAttemptsAtom)
    const extraCharacters = store.get(extraCharactersAtom)
    const uploadedCharacterSheets = store.get(uploadedCharacterSheetsAtom)
    const selectedVariantNumbers = store.get(selectedVariantNumbersAtom)
    const extraVariants = extraCharacters.map(buildExtraCharacterVariant)
    const selectedNumbersSet = new Set([
      ...selectedVariantNumbers,
      ...extraVariants.map((variant) => variant.variantNumber),
    ])
    const selectedVariants = [
      ...selectActiveVariants(castingRun, selectedNumbersSet),
      ...extraVariants,
    ]
    const allVariants = [...(castingRun?.variants ?? []), ...extraVariants]
    return {
      allVariants,
      castingRun,
      characterSheetsRecord,
      generationAttempts,
      extraCharacters,
      selectedNumbersSet,
      selectedVariants,
      threadId,
      uploadedCharacterSheets,
    }
  }

  function toggleVariantSelection(variant: FaceVariantResultItem): void {
    if (variant.status !== "ready" || !variant.imageUrl) return
    const ctx = readContext()

    if (ctx.selectedNumbersSet.has(variant.variantNumber)) {
      store.set(selectedVariantNumbersAtom, (prev) =>
        prev.filter((num) => num !== variant.variantNumber)
      )
      return
    }

    store.set(selectedVariantNumbersAtom, (prev) =>
      [...prev, variant.variantNumber].toSorted((a, b) => a - b)
    )
    void queryClient.prefetchQuery(
      buildSheetQueryOptionsForThread({
        castingRun: ctx.castingRun,
        characterSheetsRecord: ctx.characterSheetsRecord,
        generationAttempt:
          ctx.generationAttempts[ctx.threadId]?.[variant.variantNumber] ?? 0,
        extraCharacters: ctx.extraCharacters,
        queryClient,
        threadId: ctx.threadId,
        variant,
      })
    )
  }

  function confirmCastAndProceedToScene(): void {
    const ctx = readContext()
    const selectedCastCount =
      ctx.selectedVariants.length + ctx.uploadedCharacterSheets.length
    if (selectedCastCount === 0) return

    for (const variant of ctx.selectedVariants) {
      void queryClient.prefetchQuery(
        buildSheetQueryOptionsForThread({
          castingRun: ctx.castingRun,
          characterSheetsRecord: ctx.characterSheetsRecord,
          generationAttempt:
            ctx.generationAttempts[ctx.threadId]?.[variant.variantNumber] ?? 0,
          extraCharacters: ctx.extraCharacters,
          queryClient,
          threadId: ctx.threadId,
          variant,
        })
      )
    }
    store.set(requestCanvasFocusAtom, { reason: "user", stepId: "scene" })
  }

  function retryCharacterSheet(variantNumber: number): void {
    const ctx = readContext()
    const variant = ctx.allVariants.find(
      (item) => item.variantNumber === variantNumber
    )
    if (!variant) return

    const query = buildSheetQueryOptionsForThread({
      castingRun: ctx.castingRun,
      characterSheetsRecord: ctx.characterSheetsRecord,
      generationAttempt:
        ctx.generationAttempts[ctx.threadId]?.[variant.variantNumber] ?? 0,
      extraCharacters: ctx.extraCharacters,
      queryClient,
      threadId: ctx.threadId,
      variant,
    })
    void queryClient.refetchQueries({
      exact: true,
      queryKey: query.queryKey,
    })
  }

  async function ensureAllSelectedSheetsReady(): Promise<
    CharacterSheetResult[]
  > {
    const ctx = readContext()
    const generated = await Promise.all(
      ctx.selectedVariants.map(async (variant) => {
        const sheet = await queryClient.ensureQueryData(
          buildSheetQueryOptionsForThread({
            castingRun: ctx.castingRun,
            characterSheetsRecord: ctx.characterSheetsRecord,
            generationAttempt:
              ctx.generationAttempts[ctx.threadId]?.[variant.variantNumber] ??
              0,
            extraCharacters: ctx.extraCharacters,
            queryClient,
            threadId: ctx.threadId,
            variant,
          })
        )
        // An additional character may have been renamed since its sheet was made.
        return { ...sheet, label: variant.label }
      })
    )
    const uploaded: CharacterSheetResult[] = ctx.uploadedCharacterSheets.map(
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
    confirmCastAndProceedToScene,
    ensureAllSelectedSheetsReady,
    retryCharacterSheet,
    toggleVariantSelection,
  }
}
