"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { useCallback, useRef } from "react"

import {
  castingQueryKeys,
  persistUploadedMedia,
  regenerateCastingVariant,
  streamCastingVariants,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  castingRunAtom,
  characterSheetsRecordAtom,
  requestCanvasFocusAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
} from "@/lib/atoms"
import { readFileAsDataUri } from "@/lib/utils"

/**
 * Custom hook managing Step 1 (Selfie upload + optional steering notes) and
 * Step 2 (Streaming Face Variation Casting Director run + per-tile regeneration).
 * Persists uploaded selfie references to `public/generated/uploads/` on disk.
 */
export function useCastingVariantsMutation() {
  const queryClient = useQueryClient()
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const [selfieImage, setSelfieImage] = useAtom(selfieImageAtom)
  const [selfieFileName, setSelfieFileName] = useAtom(selfieFileNameAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const [castingRun, setCastingRun] = useAtom(castingRunAtom)
  const setCharacterSheetsRecord = useSetAtom(characterSheetsRecordAtom)
  const setSelectedVariantNumbers = useSetAtom(selectedVariantNumbersAtom)
  const setBurstRun = useSetAtom(burstRunAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const abortControllerRef = useRef<AbortController | null>(null)

  const resetCastingMutation = useCallback(() => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
  }, [])

  /**
   * Step 1: Reads the uploaded user selfie file and persists it to the local
   * filesystem under `public/generated/uploads/`.
   */
  const handleSelfieUpload = useCallback(
    async (file: File): Promise<void> => {
      const dataUri = await readFileAsDataUri(file)
      setSelfieFileName(file.name)
      setSelfieImage(dataUri)

      try {
        const { url } = await persistUploadedMedia({
          category: "uploads",
          dataUri,
          prefix: "selfie",
        })
        setSelfieImage(url)
      } catch {
        // Retain dataUri in memory if local upload persistence fails
      }
    },
    [setSelfieFileName, setSelfieImage]
  )

  const isCastingLoading =
    castingRun?.status === "directing" || castingRun?.status === "generating"

  /**
   * Step 2: Streams the Face Variation Casting Director agent (`POST /api/casting-variants`),
   * updating `castingRunAtom` progressively as the plan and each of the 10 portraits arrive.
   */
  const runCastingDirector = useCallback(async (): Promise<void> => {
    if (!selfieImage || isCastingLoading) return

    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    queryClient.removeQueries({
      queryKey: castingQueryKeys.characterSheets(activeThreadId),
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
        },
        (event) => {
          if (controller.signal.aborted) return

          if (event.type === "status") {
            setCastingRun((prev) =>
              prev ? { ...prev, message: event.message } : prev
            )
            return
          }

          if (event.type === "casting.plan") {
            const tileStart = Date.now()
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
            return
          }

          if (event.type === "casting.variant") {
            setCastingRun((prev) => {
              if (!prev) return prev
              return {
                ...prev,
                variants: prev.variants.map((item) =>
                  item.variantNumber === event.variant.variantNumber
                    ? event.variant
                    : item
                ),
              }
            })
            return
          }

          if (event.type === "done") {
            setCastingRun((prev) =>
              prev
                ? {
                    ...prev,
                    message: undefined,
                    status: "done",
                  }
                : prev
            )
          }
        },
        controller.signal
      )
    } catch (error) {
      if (controller.signal.aborted) return
      const message =
        error instanceof Error
          ? error.message
          : "Face Variation Casting Director failed."

      setCastingRun((prev) => ({
        coherenceNote: prev?.coherenceNote,
        error: message,
        identityAnchor: prev?.identityAnchor,
        referenceRead: prev?.referenceRead,
        status: "error",
        variants: (prev?.variants ?? []).map((item) =>
          item.status === "generating"
            ? { ...item, error: message, status: "error" }
            : item
        ),
      }))
    }
  }, [
    activeThreadId,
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
   * Regenerates a single portrait tile in place from its stored specification.
   */
  const retryCastingVariant = useCallback(
    async (variantNumber: number): Promise<void> => {
      if (!selfieImage || !castingRun) return
      const target = castingRun.variants.find(
        (item) => item.variantNumber === variantNumber
      )
      if (!target || target.status === "generating") return

      const startedAt = Date.now()
      setCastingRun((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          variants: prev.variants.map((item) =>
            item.variantNumber === variantNumber
              ? {
                  ...item,
                  error: undefined,
                  startedAt,
                  status: "generating",
                }
              : item
          ),
        }
      })

      try {
        const refreshed = await regenerateCastingVariant({
          selfieDataUri: selfieImage,
          variant: {
            label: target.label,
            prompt: target.prompt,
            transformation: target.transformation,
            variantNumber: target.variantNumber,
            wardrobe: target.wardrobe,
          },
        })

        setCastingRun((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            variants: prev.variants.map((item) =>
              item.variantNumber === variantNumber ? refreshed : item
            ),
          }
        })
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Portrait regeneration failed."

        setCastingRun((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            variants: prev.variants.map((item) =>
              item.variantNumber === variantNumber
                ? { ...item, error: message, status: "error" }
                : item
            ),
          }
        })
      }
    },
    [castingRun, selfieImage, setCastingRun]
  )

  return {
    castingError:
      castingRun?.status === "error" ? (castingRun.error ?? null) : null,
    castingRun,
    handleSelfieUpload,
    isCastingLoading,
    resetCastingMutation,
    retryCastingVariant,
    runCastingDirector,
    selfieFileName,
    selfieImage,
    setSteeringNotes,
    steeringNotes,
  }
}
