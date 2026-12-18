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
  castingVividnessAtom,
  characterSheetsRecordAtom,
  imageModelAtom,
  isThreadsHydratedAtom,
  MAIN_WARDROBE_ANALYSIS_KEY,
  propSheetsAtom,
  requestCanvasFocusAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImagesAtom,
  steeringNotesAtom,
  wardrobeImagesAtom,
  wardrobeNotesAtom,
} from "@/lib/atoms"
import {
  DIRECT_CAST_VARIANT,
  FACE_VARIANT_COUNT,
  MAX_REFERENCE_IMAGES,
  MAX_WARDROBE_IMAGES,
  resolveImageModelOption,
  WARDROBE_NOTES_MAX_LENGTH,
} from "@/lib/pipeline/constants"
import type { CharacterSheetResult, PropSheetRef } from "@/lib/pipeline/types"
import {
  beginThreadJob,
  failPendingItems,
  isRunInFlight,
  markError,
  markGenerating,
  persistDataUriAndApply,
  readCappedImageUploads,
  readWardrobeImageFiles,
  replaceFirstMediaMatch,
  resolveAttempt,
  settleRun,
  UNFINISHED_ITEM_MESSAGE,
  UNFINISHED_RUN_MESSAGE,
  updateItemBy,
  useThreadedRuns,
  writeThreadField,
} from "@/lib/runs"
import {
  getErrorMessage,
  readFileAsDataUri,
  resolveDirectWardrobeText,
} from "@/lib/utils"

import { discardMainCastVoices } from "./use-character-voices"
import { discardMainCastVideoSheets } from "./use-video-sheets"
import type { UseWardrobeAnalysis } from "./use-wardrobe-analysis"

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
  discardMainCastVideoSheets()
  setCharacterSheetsRecord((prev) =>
    Object.fromEntries(
      Object.entries(prev).filter(
        ([variantNumber]) => Number(variantNumber) > FACE_VARIANT_COUNT
      )
    )
  )
}

/** Options for {@link useCastingVariantsMutation}. */
export interface UseCastingVariantsMutationOptions {
  /** Shared wardrobe vision analysis controller. */
  wardrobeAnalysis: UseWardrobeAnalysis
}

function readIncludedPropSheets(): PropSheetRef[] | undefined {
  const included = getDefaultStore()
    .get(propSheetsAtom)
    .filter((prop) => prop.isIncluded)
    .map((prop) => ({
      imageUrl: prop.imageUrl,
      label: prop.label.trim() || "Prop",
    }))
  return included.length > 0 ? included : undefined
}

/**
 * Custom hook managing Step 01 (Selfie upload + optional wardrobe & steering notes) and
 * Step 03 (Streaming Face Variation Casting Director run + per-tile regeneration),
 * forwarding any included Step 02 character props.
 * Persists uploaded selfie and wardrobe references to `public/generated/uploads/` on disk.
 */
export function useCastingVariantsMutation({
  wardrobeAnalysis,
}: UseCastingVariantsMutationOptions) {
  const queryClient = useQueryClient()
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const isThreadsHydrated = useAtomValue(isThreadsHydratedAtom)
  const [selfieImages, setSelfieImages] = useAtom(selfieImagesAtom)
  const selfieImage = selfieImages[0] ?? null
  const [selfieFileName, setSelfieFileName] = useAtom(selfieFileNameAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const [castingVividness, setCastingVividness] = useAtom(castingVividnessAtom)
  const [wardrobeImages, setWardrobeImages] = useAtom(wardrobeImagesAtom)
  const [wardrobeNotes, setWardrobeNotes] = useAtom(wardrobeNotesAtom)
  const [castingRun, setCastingRun] = useAtom(castingRunAtom)
  const setCharacterSheetsRecord = useSetAtom(characterSheetsRecordAtom)
  const setSelectedVariantNumbers = useSetAtom(selectedVariantNumbersAtom)
  const setBurstRun = useSetAtom(burstRunAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const castingDirectorRun = useThreadedRuns()
  const isCurrentThread = () =>
    getDefaultStore().get(activeThreadIdAtom) === activeThreadId

  /**
   * Step 1: Appends up to {@link MAX_REFERENCE_IMAGES} reference portraits of
   * the same person and persists each under `public/generated/<threadId>/01-uploads/`.
   */
  async function addSelfieImages(files: readonly File[]): Promise<void> {
    const uploads = await readCappedImageUploads(
      files,
      selfieImages.length,
      MAX_REFERENCE_IMAGES
    )
    if (uploads.length === 0 || !isCurrentThread()) return

    if (selfieImages.length === 0 && uploads[0]) {
      setSelfieFileName(uploads[0].fileName)
    }

    const addedDataUris = uploads.map((upload) => upload.dataUri)
    setSelfieImages((prev) =>
      [...prev, ...addedDataUris].slice(0, MAX_REFERENCE_IMAGES)
    )

    await Promise.all(
      addedDataUris.map((dataUri) =>
        persistDataUriAndApply({
          activeThreadId,
          dataUri,
          isThreadsHydrated,
          onPersisted: (url) =>
            setSelfieImages((prev) =>
              replaceFirstMediaMatch(prev, dataUri, url)
            ),
          prefix: "selfie",
        })
      )
    )
  }

  /**
   * Step 1: Replaces the reference portrait at `index` (or uploads as primary
   * when empty) and persists it under `public/generated/<threadId>/01-uploads/`.
   */
  async function replaceSelfieImage(index: number, file: File): Promise<void> {
    if (!file.type.startsWith("image/")) return
    const dataUri = await readFileAsDataUri(file)
    if (!isCurrentThread()) return

    if (index === 0 || selfieImages.length === 0) {
      setSelfieFileName(file.name)
    }

    setSelfieImages((prev) => {
      if (prev.length === 0) return [dataUri]
      const targetIndex = Math.min(Math.max(0, index), prev.length - 1)
      const next = [...prev]
      next[targetIndex] = dataUri
      return next
    })

    await persistDataUriAndApply({
      activeThreadId,
      dataUri,
      isThreadsHydrated,
      onPersisted: (url) =>
        setSelfieImages((prev) => replaceFirstMediaMatch(prev, dataUri, url)),
      prefix: "selfie",
    })
  }

  /** Step 1: Removes one reference portrait; clears filename when none remain. */
  function removeSelfieImage(index: number): void {
    setSelfieImages((prev) => {
      const next = prev.filter((_, i) => i !== index)
      if (next.length === 0) setSelfieFileName(null)
      return next
    })
  }

  /** Step 1: Promotes the reference portrait at `index` to primary (index `0`). */
  function setPrimarySelfieImage(index: number): void {
    setSelfieImages((prev) => {
      if (index <= 0 || index >= prev.length) return prev
      const picked = prev[index]!
      return [picked, ...prev.slice(0, index), ...prev.slice(index + 1)]
    })
  }

  /** Convenience single-file upload handler (replaces primary photo). */
  async function handleSelfieUpload(file: File): Promise<void> {
    await replaceSelfieImage(0, file)
  }

  /**
   * Step 1: Adds up to {@link MAX_WARDROBE_IMAGES} clothing/wardrobe reference
   * images for the main character, persists each to `01-uploads/`, and
   * analyzes the outfit to prefill the wardrobe notes input.
   */
  async function addWardrobeImages(files: readonly File[]): Promise<void> {
    const dataUris = await readWardrobeImageFiles(files, wardrobeImages.length)
    if (dataUris.length === 0 || !isCurrentThread()) return

    const nextImages = [...wardrobeImages, ...dataUris].slice(
      0,
      MAX_WARDROBE_IMAGES
    )
    setWardrobeImages(nextImages)

    void wardrobeAnalysis.analyzeWardrobe({
      images: nextImages,
      key: MAIN_WARDROBE_ANALYSIS_KEY,
      onComplete: (description) => {
        if (description) setWardrobeNotes(description)
      },
      threadId: activeThreadId,
    })

    await Promise.all(
      dataUris.map((dataUri) =>
        persistDataUriAndApply({
          activeThreadId,
          dataUri,
          isThreadsHydrated,
          onPersisted: (url) =>
            setWardrobeImages((prev) =>
              replaceFirstMediaMatch(prev, dataUri, url)
            ),
          prefix: "wardrobe",
        })
      )
    )
  }

  /** Step 1: Removes one wardrobe reference image from the main character. */
  function removeWardrobeImage(index: number): void {
    wardrobeAnalysis.cancelWardrobeAnalysis(MAIN_WARDROBE_ANALYSIS_KEY)
    setWardrobeImages((prev) => prev.filter((_, i) => i !== index))
  }

  /** Step 1: Updates main character wardrobe notes manually, cancelling any in-flight auto-fill. */
  function updateWardrobeNotes(value: string): void {
    wardrobeAnalysis.cancelWardrobeAnalysis(MAIN_WARDROBE_ANALYSIS_KEY)
    setWardrobeNotes(value.slice(0, WARDROBE_NOTES_MAX_LENGTH))
  }

  const isCastingLoading = isRunInFlight(castingRun)

  /**
   * Step 2: Streams the Face Variation Casting Director agent (`POST /api/casting-variants`),
   * updating `castingRunAtom` progressively as the plan and each of the 10 portraits arrive.
   */
  async function runCastingDirector(): Promise<void> {
    if (selfieImages.length === 0 || isCastingLoading) return

    const threadId = activeThreadId
    const controller = castingDirectorRun.start(threadId)
    const endJob = beginThreadJob(threadId)

    clearMainCastSheets(queryClient, threadId, setCharacterSheetsRecord)
    setSelectedVariantNumbers([])
    setBurstRun(null)

    const runReferenceImages = [...selfieImages]
    const primarySelfie = runReferenceImages[0]!
    const trimmedSteeringNotes = steeringNotes.trim() || undefined
    const runVividness = castingVividness
    const trimmedWardrobeNotes = wardrobeNotes.trim() || undefined
    const runWardrobeImages =
      wardrobeImages.length > 0 ? [...wardrobeImages] : undefined
    const runPropSheets = readIncludedPropSheets()
    const readTargets = [
      runReferenceImages.length > 1
        ? `facial anatomy across ${runReferenceImages.length} angles`
        : "facial anatomy",
      runWardrobeImages ? "wardrobe" : null,
      runPropSheets ? "character props" : null,
    ].filter((part): part is string => Boolean(part))
    const initialStatusMessage =
      readTargets.length > 1
        ? `Casting Director is reading ${readTargets.slice(0, -1).join(", ")} & ${readTargets[readTargets.length - 1]}…`
        : runReferenceImages.length > 1
          ? `Casting Director is reading facial anatomy across ${runReferenceImages.length} angles…`
          : "Casting Director is reading facial anatomy & lighting…"

    const startedAt = Date.now()
    setCastingRun({
      message: initialStatusMessage,
      propSheets: runPropSheets,
      referenceImages: runReferenceImages,
      startedAt,
      status: "directing",
      variants: [],
      vividness: runVividness,
      wardrobeImages: runWardrobeImages,
      wardrobeNotes: trimmedWardrobeNotes,
    })

    requestCanvasFocus({ reason: "auto", stepId: "casting" })

    try {
      await streamCastingVariants(
        {
          propSheets: runPropSheets,
          selfieDataUri: primarySelfie,
          selfieDataUris: runReferenceImages,
          steeringNotes: trimmedSteeringNotes,
          threadId,
          vividness: runVividness,
          wardrobeImages: runWardrobeImages,
          wardrobeNotes: trimmedWardrobeNotes,
        },
        (event) => {
          if (controller.signal.aborted) return

          if (event.type === "status") {
            writeThreadField(threadId, "castingRun", (prev) =>
              prev ? { ...prev, message: event.message } : prev
            )
            return
          }

          if (event.type === "casting.plan") {
            const tileStart = Date.now()
            writeThreadField(threadId, "castingRun", (prev) => ({
              coherenceNote: event.coherenceNote,
              identityAnchor: event.identityAnchor,
              lightLock: event.lightLock,
              message: `Rendering 10 portraits with ${resolveImageModelOption(getDefaultStore().get(imageModelAtom)).longLabel} (2K)…`,
              propSheets: prev?.propSheets ?? runPropSheets,
              referenceImages: prev?.referenceImages ?? runReferenceImages,
              referenceRead: event.referenceRead,
              startedAt: prev?.startedAt ?? startedAt,
              status: "generating",
              variants: event.variants.map((spec) => ({
                ...spec,
                startedAt: tileStart,
                status: "generating",
              })),
              vividness: prev?.vividness ?? runVividness,
              wardrobeImages: prev?.wardrobeImages ?? runWardrobeImages,
              wardrobeNotes: prev?.wardrobeNotes ?? trimmedWardrobeNotes,
            }))
            return
          }

          if (event.type === "casting.variant") {
            writeThreadField(threadId, "castingRun", (prev) =>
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
            return
          }

          if (event.type === "done") {
            writeThreadField(threadId, "castingRun", (prev) =>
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
          }
        },
        controller.signal
      )
      if (controller.signal.aborted) return

      // A stream that closes without `done` or `error` must not leave the run spinning.
      writeThreadField(threadId, "castingRun", (prev) => {
        if (!prev || !isRunInFlight(prev)) return prev
        const { error, items, status } = settleRun(
          prev.variants,
          UNFINISHED_RUN_MESSAGE
        )
        return { ...prev, error, message: undefined, status, variants: items }
      })
    } catch (error) {
      if (controller.signal.aborted) return
      const message = getErrorMessage(
        error,
        "Face Variation Casting Director failed."
      )

      writeThreadField(threadId, "castingRun", (prev) => ({
        coherenceNote: prev?.coherenceNote,
        error: message,
        identityAnchor: prev?.identityAnchor,
        lightLock: prev?.lightLock,
        propSheets: prev?.propSheets ?? runPropSheets,
        referenceImages: prev?.referenceImages ?? runReferenceImages,
        referenceRead: prev?.referenceRead,
        status: "error",
        variants: failPendingItems(prev?.variants ?? [], message),
        vividness: prev?.vividness ?? runVividness,
        wardrobeImages: prev?.wardrobeImages ?? runWardrobeImages,
        wardrobeNotes: prev?.wardrobeNotes ?? trimmedWardrobeNotes,
      }))
    } finally {
      endJob()
    }
  }

  /**
   * Skip-casting path: synthesizes a single ready Character 01 variant
   * directly from the uploaded selfie and auto-selects it, bypassing the
   * Face Variation Casting Director entirely so Step 3 generates its
   * character sheet straight from the uploaded photo (dressed in any
   * attached wardrobe reference(s) and/or notes).
   */
  function runDirectCast(): void {
    if (selfieImages.length === 0 || isCastingLoading) return

    castingDirectorRun.reset(activeThreadId)

    clearMainCastSheets(queryClient, activeThreadId, setCharacterSheetsRecord)
    setBurstRun(null)

    const runReferenceImages = [...selfieImages]
    const primarySelfie = runReferenceImages[0]!
    const trimmedWardrobeNotes = wardrobeNotes.trim() || undefined
    const runWardrobeImages =
      wardrobeImages.length > 0 ? [...wardrobeImages] : undefined
    const runPropSheets = readIncludedPropSheets()

    setCastingRun({
      isDirectCast: true,
      propSheets: runPropSheets,
      referenceImages: runReferenceImages,
      startedAt: Date.now(),
      status: "done",
      variants: [
        {
          ...DIRECT_CAST_VARIANT,
          imageUrl: primarySelfie,
          status: "ready",
          wardrobe: resolveDirectWardrobeText(
            trimmedWardrobeNotes,
            Boolean(runWardrobeImages?.length)
          ),
        },
      ],
      wardrobeImages: runWardrobeImages,
      wardrobeNotes: trimmedWardrobeNotes,
    })
    setSelectedVariantNumbers([DIRECT_CAST_VARIANT.variantNumber])

    requestCanvasFocus({ reason: "auto", stepId: "sheets" })
  }

  /**
   * Regenerates a single portrait tile in place from its stored specification.
   */
  async function retryCastingVariant(variantNumber: number): Promise<void> {
    if (!castingRun) return
    const runReferenceImages =
      castingRun.referenceImages && castingRun.referenceImages.length > 0
        ? castingRun.referenceImages
        : selfieImages
    const primarySelfie = runReferenceImages[0]
    if (!primarySelfie) return
    const target = castingRun.variants.find(
      (item) => item.variantNumber === variantNumber
    )
    if (!target || target.status === "generating") return

    const threadId = activeThreadId
    const endJob = beginThreadJob(threadId)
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
        propSheets: castingRun.propSheets,
        selfieDataUri: primarySelfie,
        selfieDataUris: runReferenceImages,
        threadId,
        variant: {
          label: target.label,
          prompt: target.prompt,
          transformation: target.transformation,
          variantNumber: target.variantNumber,
          wardrobe: target.wardrobe,
        },
        wardrobeImages: castingRun.wardrobeImages,
      })

      writeThreadField(threadId, "castingRun", (prev) =>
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
    } catch (error) {
      const message = getErrorMessage(error, "Portrait regeneration failed.")

      writeThreadField(threadId, "castingRun", (prev) =>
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
    } finally {
      endJob()
    }
  }

  return {
    addSelfieImages,
    addWardrobeImages,
    castingError:
      castingRun?.status === "error" ? (castingRun.error ?? null) : null,
    castingRun,
    castingVividness,
    handleSelfieUpload,
    isCastingLoading,
    removeSelfieImage,
    removeWardrobeImage,
    replaceSelfieImage,
    resetCastingMutation: castingDirectorRun.reset,
    retryCastingVariant,
    runCastingDirector,
    runDirectCast,
    selfieFileName,
    selfieImage,
    selfieImages,
    setCastingVividness,
    setPrimarySelfieImage,
    setSteeringNotes,
    setWardrobeNotes: updateWardrobeNotes,
    steeringNotes,
    wardrobeImages,
    wardrobeNotes,
  }
}
