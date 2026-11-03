"use client"

import { useAtom, useSetAtom } from "jotai"

import {
  burstErrorAtom,
  burstResultAtom,
  burstStatusMessageAtom,
  castingErrorAtom,
  castingResultAtom,
  characterSheetsMapAtom,
  type CharacterSheetsProgress,
  inspectedMediaAtom,
  isBurstLoadingAtom,
  isCastingLoadingAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
  workflowStageAtom,
} from "@/lib/atoms"
import type {
  BurstVideosBatchOutput,
  CharacterSheetResult,
  CharacterSheetStateEntry,
  FaceVariantResultItem,
  FaceVariantsBatchOutput,
} from "@/lib/pipeline/types"

/**
 * Shared module-level registry of in-flight background character sheet promises,
 * keyed by `variantNumber` (1–10). Allows Step 6 (`runBurstShooting`) to await
 * any background GPT Image 2.5 Sunburst sheet jobs started in Step 3.
 */
const inFlightSheetPromises = new Map<
  number,
  Promise<CharacterSheetResult | null>
>()

/**
 * Extracts a human-readable error message from a non-OK `fetch` Response.
 */
async function readErrorMessageFromResponse(
  response: Response,
  fallbackLabel: string
): Promise<string> {
  try {
    const errorPayload = (await response.json()) as { error?: string }
    if (errorPayload?.error) {
      return errorPayload.error
    }
  } catch {
    // Ignore JSON parse errors on non-JSON error responses.
  }
  return `${fallbackLabel} (${response.status})`
}

/**
 * Converts a browser `File` object into a base64 `data:` URI string.
 *
 * @param file - Image file selected or dropped by the user.
 * @returns Promise resolving to the base64 data URI.
 */
export function readFileAsDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result)
      } else {
        reject(new Error("Failed to read file as data URI."))
      }
    }
    reader.onerror = () => {
      reject(new Error("Error reading uploaded image file."))
    }
    reader.readAsDataURL(file)
  })
}

/**
 * Custom hook encapsulating the 6-step agentic casting and burst shooting
 * workflow, including automatic background GPT Image 2.5 Sunburst character
 * sheet generation and synchronization before Seedance 2.5 burst shooting.
 */
export function useCastingWorkflow() {
  const [workflowStage, setWorkflowStage] = useAtom(workflowStageAtom)
  const [selfieImage, setSelfieImage] = useAtom(selfieImageAtom)
  const [selfieFileName, setSelfieFileName] = useAtom(selfieFileNameAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const [castingResult, setCastingResult] = useAtom(castingResultAtom)
  const [isCastingLoading, setIsCastingLoading] = useAtom(isCastingLoadingAtom)
  const [castingError, setCastingError] = useAtom(castingErrorAtom)
  const [selectedVariantNumbers, setSelectedVariantNumbers] = useAtom(
    selectedVariantNumbersAtom
  )
  const [characterSheetsMap, setCharacterSheetsMap] = useAtom(
    characterSheetsMapAtom
  )
  const [sceneStillImage, setSceneStillImage] = useAtom(sceneStillImageAtom)
  const [sceneStillFileName, setSceneStillFileName] = useAtom(
    sceneStillFileNameAtom
  )
  const [sceneBrief, setSceneBrief] = useAtom(sceneBriefAtom)
  const [burstResult, setBurstResult] = useAtom(burstResultAtom)
  const [isBurstLoading, setIsBurstLoading] = useAtom(isBurstLoadingAtom)
  const [burstStatusMessage, setBurstStatusMessage] = useAtom(
    burstStatusMessageAtom
  )
  const [burstError, setBurstError] = useAtom(burstErrorAtom)
  const setInspectedMedia = useSetAtom(inspectedMediaAtom)

  const selectedSet = new Set(selectedVariantNumbers)
  const selectedVariants: FaceVariantResultItem[] = castingResult
    ? castingResult.variants.filter(
        (variant) =>
          selectedSet.has(variant.variantNumber) &&
          variant.success &&
          Boolean(variant.imageUrl)
      )
    : []

  const selectedCharacterSheets: CharacterSheetStateEntry[] =
    selectedVariants.map((variant) => {
      const existing = characterSheetsMap[variant.variantNumber]
      if (existing) return existing
      return {
        label: variant.label,
        status: "idle",
        variantNumber: variant.variantNumber,
      }
    })

  let completedCount = 0
  let erroredCount = 0
  let pendingCount = 0
  for (const entry of selectedCharacterSheets) {
    if (entry.status === "ready" && entry.sheetImageUrl) {
      completedCount += 1
    } else if (entry.status === "error") {
      erroredCount += 1
    } else if (entry.status === "pending") {
      pendingCount += 1
    }
  }

  const characterSheetsProgress: CharacterSheetsProgress = {
    completed: completedCount,
    errored: erroredCount,
    isAllReady:
      selectedCharacterSheets.length > 0 &&
      completedCount === selectedCharacterSheets.length,
    pending: pendingCount,
    total: selectedCharacterSheets.length,
  }

  /**
   * Starts background generation of a Three-Panel Body Composite character sheet
   * via `POST /api/character-sheets` (GPT Image 2.5 Sunburst) for a single variant
   * if not already completed or in flight.
   */
  function dispatchCharacterSheetInBackground(
    variant: FaceVariantResultItem,
    forceRetry = false
  ): Promise<CharacterSheetResult | null> {
    const { imageUrl, label, transformation, variantNumber, wardrobe } = variant
    if (!imageUrl) {
      return Promise.resolve(null)
    }

    const existingEntry = characterSheetsMap[variantNumber]
    if (
      !forceRetry &&
      existingEntry?.status === "ready" &&
      existingEntry.sheetImageUrl
    ) {
      return Promise.resolve({
        label: existingEntry.label,
        prompt: existingEntry.prompt ?? "",
        sheetImageUrl: existingEntry.sheetImageUrl,
        variantNumber,
      })
    }

    const existingPromise = inFlightSheetPromises.get(variantNumber)
    if (!forceRetry && existingPromise) {
      return existingPromise
    }

    setCharacterSheetsMap((prev) => ({
      ...prev,
      [variantNumber]: {
        label,
        status: "pending",
        variantNumber,
      },
    }))

    const promise = (async (): Promise<CharacterSheetResult | null> => {
      try {
        const response = await fetch("/api/character-sheets", {
          body: JSON.stringify({
            label,
            transformation,
            variantImageUrl: imageUrl,
            variantNumber,
            wardrobe,
          }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        })

        if (!response.ok) {
          throw new Error(
            await readErrorMessageFromResponse(
              response,
              "Character sheet failed"
            )
          )
        }

        const payload = (await response.json()) as CharacterSheetResult

        setCharacterSheetsMap((prev) => ({
          ...prev,
          [variantNumber]: {
            label: payload.label,
            prompt: payload.prompt,
            sheetImageUrl: payload.sheetImageUrl,
            status: "ready",
            variantNumber: payload.variantNumber,
          },
        }))

        return payload
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Character sheet generation failed."
        setCharacterSheetsMap((prev) => ({
          ...prev,
          [variantNumber]: {
            error: message,
            label,
            status: "error",
            variantNumber,
          },
        }))
        return null
      } finally {
        inFlightSheetPromises.delete(variantNumber)
      }
    })()

    inFlightSheetPromises.set(variantNumber, promise)
    return promise
  }

  /**
   * Step 1: Reads the uploaded user selfie file into state.
   */
  async function handleSelfieUpload(file: File): Promise<void> {
    const dataUri = await readFileAsDataUri(file)
    setSelfieImage(dataUri)
    setSelfieFileName(file.name)
    setCastingError(null)
  }

  /**
   * Step 2: Invokes the Face Variation Casting Director agent (`POST /api/casting-variants`)
   * to generate 10 character variants with Nano Banana Pro.
   */
  async function runCastingDirector(): Promise<void> {
    if (!selfieImage || isCastingLoading) return

    setIsCastingLoading(true)
    setCastingError(null)

    try {
      const response = await fetch("/api/casting-variants", {
        body: JSON.stringify({
          selfieDataUri: selfieImage,
          steeringNotes: steeringNotes.trim() || undefined,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      })

      if (!response.ok) {
        throw new Error(
          await readErrorMessageFromResponse(
            response,
            "Casting Director failed"
          )
        )
      }

      const payload = (await response.json()) as FaceVariantsBatchOutput

      inFlightSheetPromises.clear()
      setCharacterSheetsMap({})
      setSelectedVariantNumbers([])
      setBurstResult(null)
      setCastingResult(payload)
      setWorkflowStage("variants")
    } catch (error) {
      setCastingError(
        error instanceof Error
          ? error.message
          : "Face Variation Casting Director encountered an error."
      )
    } finally {
      setIsCastingLoading(false)
    }
  }

  /**
   * Step 3: Toggles selection of a character variant and immediately kicks off
   * its background GPT Image 2.5 Sunburst character sheet generation when selected.
   */
  function toggleVariantSelection(variant: FaceVariantResultItem): void {
    if (!variant.success || !variant.imageUrl) return

    if (selectedSet.has(variant.variantNumber)) {
      setSelectedVariantNumbers((prev) =>
        prev.filter((num) => num !== variant.variantNumber)
      )
      return
    }

    setSelectedVariantNumbers((prev) =>
      [...prev, variant.variantNumber].sort((a, b) => a - b)
    )
    void dispatchCharacterSheetInBackground(variant)
  }

  /**
   * Step 3 -> Step 4: Confirms the selected variants, ensures background
   * character sheet jobs are running for all selections, and advances to the
   * Scene Visual Still setup stage.
   */
  function confirmCastAndProceedToScene(): void {
    if (selectedVariants.length === 0) return

    for (const variant of selectedVariants) {
      void dispatchCharacterSheetInBackground(variant)
    }
    setWorkflowStage("scene")
  }

  /**
   * Retries a failed background character sheet generation for a specific variant.
   */
  function retryCharacterSheet(variantNumber: number): void {
    const variant = castingResult?.variants.find(
      (item) => item.variantNumber === variantNumber
    )
    if (!variant) return
    void dispatchCharacterSheetInBackground(variant, true)
  }

  /**
   * Step 4: Reads the uploaded 16:9 Scene Visual Still file into state.
   */
  async function handleSceneStillUpload(file: File): Promise<void> {
    const dataUri = await readFileAsDataUri(file)
    setSceneStillImage(dataUri)
    setSceneStillFileName(file.name)
    setBurstError(null)
  }

  /**
   * Step 5 & Step 6: Awaits any remaining background GPT Image 2.5 Sunburst
   * character sheets for the selected variants, then invokes the Burst Shooting
   * Director agent (`POST /api/burst-videos`) to generate six 5-second burst
   * videos with Seedance 2.5 Draft.
   */
  async function runBurstShooting(): Promise<void> {
    if (!sceneStillImage || selectedVariants.length === 0 || isBurstLoading) {
      return
    }

    setIsBurstLoading(true)
    setBurstError(null)
    setBurstStatusMessage(
      "Synchronizing background GPT Image 2.5 Sunburst character sheets..."
    )

    try {
      const resolvedSheets: CharacterSheetResult[] = []

      const sheetPromises = selectedVariants.map((variant) =>
        dispatchCharacterSheetInBackground(variant)
      )
      const settledSheets = await Promise.all(sheetPromises)

      for (const sheet of settledSheets) {
        if (sheet && sheet.sheetImageUrl) {
          resolvedSheets.push(sheet)
        }
      }

      if (resolvedSheets.length !== selectedVariants.length) {
        throw new Error(
          "One or more character sheets failed to generate. Please retry the failed sheet in the tray above."
        )
      }

      setBurstStatusMessage(
        "Burst Shooting Director agent is staging 6 Seedance 2.5 Draft burst videos (5s each)..."
      )

      const response = await fetch("/api/burst-videos", {
        body: JSON.stringify({
          characterSheets: resolvedSheets.map((sheet) => ({
            label: sheet.label,
            sheetImageUrl: sheet.sheetImageUrl,
            variantNumber: sheet.variantNumber,
          })),
          sceneBrief: sceneBrief.trim() || undefined,
          sceneStillDataUri: sceneStillImage,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      })

      if (!response.ok) {
        throw new Error(
          await readErrorMessageFromResponse(
            response,
            "Burst Shooting Director failed"
          )
        )
      }

      const payload = (await response.json()) as BurstVideosBatchOutput

      setBurstResult(payload)
      setWorkflowStage("burst")
    } catch (error) {
      setBurstError(
        error instanceof Error
          ? error.message
          : "Burst Shooting Director encountered an error."
      )
    } finally {
      setIsBurstLoading(false)
      setBurstStatusMessage(null)
    }
  }

  /**
   * Resets the entire studio session back to Step 1.
   */
  function resetWorkflow(): void {
    inFlightSheetPromises.clear()
    setWorkflowStage("selfie")
    setSelfieImage(null)
    setSelfieFileName(null)
    setSteeringNotes("")
    setCastingResult(null)
    setCastingError(null)
    setSelectedVariantNumbers([])
    setCharacterSheetsMap({})
    setSceneStillImage(null)
    setSceneStillFileName(null)
    setSceneBrief("")
    setBurstResult(null)
    setBurstError(null)
    setBurstStatusMessage(null)
    setInspectedMedia(null)
  }

  return {
    burstError,
    burstResult,
    burstStatusMessage,
    castingError,
    castingResult,
    characterSheetsMap,
    characterSheetsProgress,
    confirmCastAndProceedToScene,
    handleSceneStillUpload,
    handleSelfieUpload,
    isBurstLoading,
    isCastingLoading,
    openLightbox: setInspectedMedia,
    resetWorkflow,
    retryCharacterSheet,
    runBurstShooting,
    runCastingDirector,
    sceneBrief,
    sceneStillFileName,
    sceneStillImage,
    selectedCharacterSheets,
    selectedVariantNumbers,
    selectedVariants,
    selfieFileName,
    selfieImage,
    setSceneBrief,
    setSteeringNotes,
    setWorkflowStage,
    steeringNotes,
    toggleVariantSelection,
    workflowStage,
  }
}
