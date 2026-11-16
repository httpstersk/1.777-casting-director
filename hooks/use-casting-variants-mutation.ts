"use client"

import { type QueryClient, useQueryClient } from "@tanstack/react-query"
import { getDefaultStore, useAtom, useAtomValue, useSetAtom } from "jotai"

import {
  castingQueryKeys,
  regenerateCastingVariant,
  streamCastingVariants,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  castingRunAtom,
  characterSheetsRecordAtom,
  imageModelAtom,
  isThreadsHydratedAtom,
  requestCanvasFocusAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
} from "@/lib/atoms"
import {
  DIRECT_CAST_VARIANT,
  FACE_VARIANT_COUNT,
  resolveImageModelOption,
} from "@/lib/pipeline/constants"
import type { CharacterSheetResult } from "@/lib/pipeline/types"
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
  useAbortableRun,
  useMediaUploadPersistence,
  writeIfActiveThread,
} from "@/lib/runs"
import { getErrorMessage } from "@/lib/utils"

import { discardMainCastVoices } from "./use-character-voices"

/** True for a sheet query that belongs to the main character's variants, not an additional character. */
function isMainCastSheetQuery(queryKey: readonly unknown[]): boolean {
  const variantNumber = queryKey[3]
  return (
    typeof variantNumber === "number" && variantNumber <= FACE_VARIANT_COUNT
  )
}

/**
 * Drops the main character's cached character sheets and their voices: a new
 * cast is new people. Additional characters are not part of casting, so
 * recasting must leave their sheets and voices in place.
 */
function clearMainCastSheets(
  queryClient: QueryClient,
  threadId: string,
  setCharacterSheetsRecord: (
    update: (
      prev: Record<number, CharacterSheetResult>
    ) => Record<number, CharacterSheetResult>
  ) => void
): void {
  queryClient.removeQueries({
    predicate: (query) => isMainCastSheetQuery(query.queryKey),
    queryKey: castingQueryKeys.characterSheets(threadId),
  })
  discardMainCastVoices()
  setCharacterSheetsRecord((prev) =>
    Object.fromEntries(
      Object.entries(prev).filter(
        ([variantNumber]) => Number(variantNumber) > FACE_VARIANT_COUNT
      )
    )
  )
}

/**
 * Custom hook managing Step 1 (Selfie upload + optional steering notes) and
 * Step 2 (Streaming Face Variation Casting Director run + per-tile regeneration).
 * Persists uploaded selfie references to `public/generated/uploads/` on disk.
 */
export function useCastingVariantsMutation() {
  const queryClient = useQueryClient()
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const isThreadsHydrated = useAtomValue(isThreadsHydratedAtom)
  const [selfieImage, setSelfieImage] = useAtom(selfieImageAtom)
  const [selfieFileName, setSelfieFileName] = useAtom(selfieFileNameAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const [castingRun, setCastingRun] = useAtom(castingRunAtom)
  const setCharacterSheetsRecord = useSetAtom(characterSheetsRecordAtom)
  const setSelectedVariantNumbers = useSetAtom(selectedVariantNumbersAtom)
  const setBurstRun = useSetAtom(burstRunAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const castingDirectorRun = useAbortableRun()
  const { uploadAndPersist } = useMediaUploadPersistence(
    activeThreadId,
    isThreadsHydrated
  )

  /**
   * Step 1: Reads the uploaded user selfie file and persists it to the local
   * filesystem under `public/generated/<threadId>/01-uploads/`.
   */
  async function handleSelfieUpload(file: File): Promise<void> {
    await uploadAndPersist(file, {
      onFileName: setSelfieFileName,
      onImage: setSelfieImage,
      prefix: "selfie",
    })
  }

  const isCastingLoading = isRunInFlight(castingRun)

  /**
   * Step 2: Streams the Face Variation Casting Director agent (`POST /api/casting-variants`),
   * updating `castingRunAtom` progressively as the plan and each of the 10 portraits arrive.
   */
  async function runCastingDirector(): Promise<void> {
    if (!selfieImage || isCastingLoading) return

    const threadId = activeThreadId
    const controller = castingDirectorRun.start()

    clearMainCastSheets(queryClient, threadId, setCharacterSheetsRecord)
    setSelectedVariantNumbers([])
    setBurstRun(null)

    const startedAt = Date.now()
    setCastingRun({
      message: "Casting Director is reading facial anatomy & lighting…",
      startedAt,
      status: "directing",
      variants: [],
    })

    requestCanvasFocus({ reason: "auto", stepId: "casting" })

    // Computed before the `try` because the React Compiler cannot compile
    // conditional expressions directly inside a try/catch block.
    const trimmedSteeringNotes = steeringNotes.trim() || undefined

    try {
      await streamCastingVariants(
        {
          selfieDataUri: selfieImage,
          steeringNotes: trimmedSteeringNotes,
          threadId,
        },
        (event) => {
          if (controller.signal.aborted) return

          if (event.type === "status") {
            writeIfActiveThread(threadId, () => {
              setCastingRun((prev) =>
                prev ? { ...prev, message: event.message } : prev
              )
            })
            return
          }

          if (event.type === "casting.plan") {
            const tileStart = Date.now()
            writeIfActiveThread(threadId, () => {
              setCastingRun((prev) => ({
                coherenceNote: event.coherenceNote,
                identityAnchor: event.identityAnchor,
                message: `Rendering 10 portraits with ${resolveImageModelOption(getDefaultStore().get(imageModelAtom)).longLabel} (2K)…`,
                referenceRead: event.referenceRead,
                startedAt: prev?.startedAt ?? startedAt,
                status: "generating",
                variants: event.variants.map((spec) => ({
                  ...spec,
                  startedAt: tileStart,
                  status: "generating",
                })),
              }))
            })
            return
          }

          if (event.type === "casting.variant") {
            writeIfActiveThread(threadId, () => {
              setCastingRun((prev) =>
                prev
                  ? {
                      ...prev,
                      variants: updateItemBy(
                        prev.variants,
                        (item) => item.variantNumber,
                        event.variant.variantNumber,
                        () => event.variant
                      ),
                    }
                  : prev
              )
            })
            return
          }

          if (event.type === "done") {
            writeIfActiveThread(threadId, () => {
              setCastingRun((prev) =>
                prev
                  ? {
                      ...prev,
                      message: undefined,
                      status: "done",
                      variants: failPendingItems(
                        prev.variants,
                        UNFINISHED_ITEM_MESSAGE
                      ),
                    }
                  : prev
              )
            })
          }
        },
        controller.signal
      )
      if (controller.signal.aborted) return

      // A stream that closes without `done` or `error` must not leave the run spinning.
      writeIfActiveThread(threadId, () => {
        setCastingRun((prev) => {
          if (!prev || !isRunInFlight(prev)) return prev
          const { error, items, status } = settleRun(
            prev.variants,
            UNFINISHED_RUN_MESSAGE
          )
          return { ...prev, error, message: undefined, status, variants: items }
        })
      })
    } catch (error) {
      if (controller.signal.aborted) return
      const message = getErrorMessage(
        error,
        "Face Variation Casting Director failed."
      )

      writeIfActiveThread(threadId, () => {
        setCastingRun((prev) => ({
          coherenceNote: prev?.coherenceNote,
          error: message,
          identityAnchor: prev?.identityAnchor,
          referenceRead: prev?.referenceRead,
          status: "error",
          variants: failPendingItems(prev?.variants ?? [], message),
        }))
      })
    }
  }

  /**
   * Skip-casting path: synthesizes a single ready Character 01 variant
   * directly from the uploaded selfie and auto-selects it, bypassing the
   * Face Variation Casting Director entirely so Step 3 generates its
   * character sheet straight from the uploaded photo.
   */
  function runDirectCast(): void {
    if (!selfieImage || isCastingLoading) return

    castingDirectorRun.reset()

    clearMainCastSheets(queryClient, activeThreadId, setCharacterSheetsRecord)
    setBurstRun(null)

    setCastingRun({
      isDirectCast: true,
      startedAt: Date.now(),
      status: "done",
      variants: [
        {
          ...DIRECT_CAST_VARIANT,
          imageUrl: selfieImage,
          status: "ready",
        },
      ],
    })
    setSelectedVariantNumbers([DIRECT_CAST_VARIANT.variantNumber])

    requestCanvasFocus({ reason: "auto", stepId: "sheets" })
  }

  /**
   * Regenerates a single portrait tile in place from its stored specification.
   */
  async function retryCastingVariant(variantNumber: number): Promise<void> {
    if (!selfieImage || !castingRun) return
    const target = castingRun.variants.find(
      (item) => item.variantNumber === variantNumber
    )
    if (!target || target.status === "generating") return

    const threadId = activeThreadId
    const startedAt = Date.now()
    setCastingRun((prev) =>
      prev
        ? {
            ...prev,
            variants: updateItemBy(
              prev.variants,
              (item) => item.variantNumber,
              variantNumber,
              (item) => markGenerating(item, startedAt)
            ),
          }
        : prev
    )

    try {
      const refreshed = await regenerateCastingVariant({
        selfieDataUri: selfieImage,
        threadId,
        variant: {
          label: target.label,
          prompt: target.prompt,
          transformation: target.transformation,
          variantNumber: target.variantNumber,
          wardrobe: target.wardrobe,
        },
      })

      writeIfActiveThread(threadId, () => {
        setCastingRun((prev) =>
          prev
            ? {
                ...prev,
                variants: updateItemBy(
                  prev.variants,
                  (item) => item.variantNumber,
                  variantNumber,
                  (item) => resolveAttempt(item, startedAt, () => refreshed)
                ),
              }
            : prev
        )
      })
    } catch (error) {
      const message = getErrorMessage(error, "Portrait regeneration failed.")

      writeIfActiveThread(threadId, () => {
        setCastingRun((prev) =>
          prev
            ? {
                ...prev,
                variants: updateItemBy(
                  prev.variants,
                  (item) => item.variantNumber,
                  variantNumber,
                  (item) =>
                    resolveAttempt(item, startedAt, () =>
                      markError(item, message)
                    )
                ),
              }
            : prev
        )
      })
    }
  }

  return {
    castingError:
      castingRun?.status === "error" ? (castingRun.error ?? null) : null,
    castingRun,
    handleSelfieUpload,
    isCastingLoading,
    resetCastingMutation: castingDirectorRun.reset,
    retryCastingVariant,
    runCastingDirector,
    runDirectCast,
    selfieFileName,
    selfieImage,
    setSteeringNotes,
    steeringNotes,
  }
}
