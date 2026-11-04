"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { useCallback } from "react"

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
  isThreadsHydratedAtom,
  requestCanvasFocusAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
} from "@/lib/atoms"
import { DIRECT_CAST_VARIANT } from "@/lib/pipeline/constants"
import {
  failPendingItems,
  markError,
  markGenerating,
  updateItemBy,
  useAbortableRun,
  useMediaUploadPersistence,
  writeIfActiveThread,
} from "@/lib/runs"
import { getErrorMessage } from "@/lib/utils"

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
  const handleSelfieUpload = useCallback(
    (file: File): Promise<void> =>
      uploadAndPersist(file, {
        onFileName: setSelfieFileName,
        onImage: setSelfieImage,
        prefix: "selfie",
      }),
    [setSelfieFileName, setSelfieImage, uploadAndPersist]
  )

  const isCastingLoading =
    castingRun?.status === "directing" || castingRun?.status === "generating"

  /**
   * Step 2: Streams the Face Variation Casting Director agent (`POST /api/casting-variants`),
   * updating `castingRunAtom` progressively as the plan and each of the 10 portraits arrive.
   */
  const runCastingDirector = useCallback(async (): Promise<void> => {
    if (!selfieImage || isCastingLoading) return

    const threadId = activeThreadId
    const controller = castingDirectorRun.start()

    queryClient.removeQueries({
      queryKey: castingQueryKeys.characterSheets(threadId),
    })
    setCharacterSheetsRecord({})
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

    try {
      await streamCastingVariants(
        {
          selfieDataUri: selfieImage,
          steeringNotes: steeringNotes.trim() || undefined,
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
                message: "Rendering 10 portraits with Nano Banana Pro (2K)…",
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
                prev ? { ...prev, message: undefined, status: "done" } : prev
              )
            })
          }
        },
        controller.signal
      )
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
  }, [
    activeThreadId,
    castingDirectorRun,
    isCastingLoading,
    queryClient,
    requestCanvasFocus,
    selfieImage,
    setBurstRun,
    setCastingRun,
    setCharacterSheetsRecord,
    setSelectedVariantNumbers,
    steeringNotes,
  ])

  /**
   * Skip-casting path: synthesizes a single ready Character 01 variant
   * directly from the uploaded selfie and auto-selects it, bypassing the
   * Face Variation Casting Director entirely so Step 3 generates its
   * character sheet straight from the uploaded photo.
   */
  const runDirectCast = useCallback((): void => {
    if (!selfieImage || isCastingLoading) return

    castingDirectorRun.reset()

    queryClient.removeQueries({
      queryKey: castingQueryKeys.characterSheets(activeThreadId),
    })
    setCharacterSheetsRecord({})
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
  }, [
    activeThreadId,
    castingDirectorRun,
    isCastingLoading,
    queryClient,
    requestCanvasFocus,
    selfieImage,
    setBurstRun,
    setCastingRun,
    setCharacterSheetsRecord,
    setSelectedVariantNumbers,
  ])

  /**
   * Regenerates a single portrait tile in place from its stored specification.
   */
  const retryCastingVariant = useCallback(
    async (variantNumber: number): Promise<void> => {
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
                    () => refreshed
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
                    (item) => markError(item, message)
                  ),
                }
              : prev
          )
        })
      }
    },
    [activeThreadId, castingRun, selfieImage, setCastingRun]
  )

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
