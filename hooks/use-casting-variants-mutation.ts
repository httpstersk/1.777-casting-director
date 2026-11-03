"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useAtom, useAtomValue, useSetAtom } from "jotai"

import {
  castingMutationKeys,
  castingQueryKeys,
  fetchCastingVariants,
  type FetchCastingVariantsInput,
  persistUploadedMedia,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstResultAtom,
  castingResultAtom,
  characterSheetsRecordAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
  workflowStageAtom,
} from "@/lib/atoms"
import { readFileAsDataUri } from "@/lib/utils"

/**
 * Custom hook managing Step 1 (Selfie upload + optional steering notes) and
 * Step 2 (Face Variation Casting Director mutation via TanStack Query).
 * Persists uploaded selfie references to `public/generated/uploads/` on disk.
 */
export function useCastingVariantsMutation() {
  const queryClient = useQueryClient()
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const [selfieImage, setSelfieImage] = useAtom(selfieImageAtom)
  const [selfieFileName, setSelfieFileName] = useAtom(selfieFileNameAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const [castingResult, setCastingResult] = useAtom(castingResultAtom)
  const setCharacterSheetsRecord = useSetAtom(characterSheetsRecordAtom)
  const setSelectedVariantNumbers = useSetAtom(selectedVariantNumbersAtom)
  const setBurstResult = useSetAtom(burstResultAtom)
  const setWorkflowStage = useSetAtom(workflowStageAtom)

  const mutation = useMutation({
    mutationFn: (payload: FetchCastingVariantsInput) =>
      fetchCastingVariants(payload),
    mutationKey: castingMutationKeys.castingVariants,
    onSuccess: (payload) => {
      queryClient.removeQueries({
        queryKey: castingQueryKeys.characterSheets(activeThreadId),
      })
      setCharacterSheetsRecord({})
      setSelectedVariantNumbers([])
      setBurstResult(null)
      setCastingResult(payload)
      setWorkflowStage("variants")
    },
  })

  /**
   * Step 1: Reads the uploaded user selfie file and persists it to the local
   * filesystem under `public/generated/uploads/`.
   */
  async function handleSelfieUpload(file: File): Promise<void> {
    const dataUri = await readFileAsDataUri(file)
    setSelfieFileName(file.name)
    setSelfieImage(dataUri)
    mutation.reset()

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
  }

  /**
   * Step 2: Executes the Face Variation Casting Director mutation to generate
   * 10 character variants with Nano Banana Pro.
   */
  async function runCastingDirector(): Promise<void> {
    if (!selfieImage || mutation.isPending) return

    await mutation
      .mutateAsync({
        selfieDataUri: selfieImage,
        steeringNotes: steeringNotes.trim() || undefined,
      })
      .catch(() => undefined)
  }

  return {
    castingError:
      mutation.error instanceof Error ? mutation.error.message : null,
    castingResult,
    handleSelfieUpload,
    isCastingLoading: mutation.isPending,
    resetCastingMutation: mutation.reset,
    runCastingDirector,
    selfieFileName,
    selfieImage,
    setSteeringNotes,
    steeringNotes,
  }
}
