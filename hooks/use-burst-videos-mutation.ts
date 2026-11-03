"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useAtom, useSetAtom } from "jotai"

import {
  castingMutationKeys,
  fetchBurstVideos,
  persistUploadedMedia,
} from "@/lib/api"
import {
  burstResultAtom,
  burstStatusMessageAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  workflowStageAtom,
} from "@/lib/atoms"
import type {
  CharacterSheetResult,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"
import { readFileAsDataUri } from "@/lib/utils"

/** Options passed to {@link useBurstVideosMutation}. */
export interface UseBurstVideosMutationOptions {
  /** Awaits all background character sheets for the currently selected variants. */
  ensureAllSelectedSheetsReady: () => Promise<CharacterSheetResult[]>
  /** Currently selected character variants from Step 3. */
  selectedVariants: readonly FaceVariantResultItem[]
}

/**
 * Custom hook managing Step 4 (Scene Visual Still upload + optional brief) and
 * Step 6 (Burst Shooting Director mutation via TanStack Query).
 * Persists uploaded 16:9 scene stills to `public/generated/uploads/` on disk.
 */
export function useBurstVideosMutation({
  ensureAllSelectedSheetsReady,
  selectedVariants,
}: UseBurstVideosMutationOptions) {
  const queryClient = useQueryClient()
  const [sceneStillImage, setSceneStillImage] = useAtom(sceneStillImageAtom)
  const [sceneStillFileName, setSceneStillFileName] = useAtom(
    sceneStillFileNameAtom
  )
  const [sceneBrief, setSceneBrief] = useAtom(sceneBriefAtom)
  const [burstResult, setBurstResult] = useAtom(burstResultAtom)
  const [burstStatusMessage, setBurstStatusMessage] = useAtom(
    burstStatusMessageAtom
  )
  const setWorkflowStage = useSetAtom(workflowStageAtom)

  const mutation = useMutation({
    mutationFn: async () => {
      if (!sceneStillImage) {
        throw new Error("Please upload a 16:9 Scene Visual Still first.")
      }

      setBurstStatusMessage(
        "Synchronizing background GPT Image 2.5 Sunburst character sheets..."
      )

      const resolvedSheets = await ensureAllSelectedSheetsReady()

      if (resolvedSheets.length !== selectedVariants.length) {
        throw new Error(
          "One or more character sheets failed to generate. Please retry the failed sheet in the tray above."
        )
      }

      setBurstStatusMessage(
        "Burst Shooting Director agent is staging 6 Seedance 2.5 Draft burst videos (5s each)..."
      )

      return fetchBurstVideos({
        characterSheets: resolvedSheets.map((sheet) => ({
          label: sheet.label,
          sheetImageUrl: sheet.sheetImageUrl,
          variantNumber: sheet.variantNumber,
        })),
        sceneBrief: sceneBrief.trim() || undefined,
        sceneStillDataUri: sceneStillImage,
      })
    },
    mutationKey: castingMutationKeys.burstVideos,
    onSettled: () => {
      setBurstStatusMessage(null)
    },
    onSuccess: (payload) => {
      queryClient.setQueryData(castingMutationKeys.burstVideos, payload)
      setBurstResult(payload)
      setWorkflowStage("burst")
    },
  })

  /**
   * Step 4: Reads the uploaded 16:9 Scene Visual Still file and persists it
   * to `public/generated/uploads/` on the local filesystem.
   */
  async function handleSceneStillUpload(file: File): Promise<void> {
    const dataUri = await readFileAsDataUri(file)
    setSceneStillFileName(file.name)
    setSceneStillImage(dataUri)
    mutation.reset()

    try {
      const { url } = await persistUploadedMedia({
        category: "uploads",
        dataUri,
        prefix: "scene-still",
      })
      setSceneStillImage(url)
    } catch {
      // Retain dataUri in memory if local upload persistence fails
    }
  }

  /**
   * Step 5 & Step 6: Synchronizes background character sheets and runs the
   * Burst Shooting Director mutation to generate six 5-second Seedance 2.5 bursts.
   */
  async function runBurstShooting(): Promise<void> {
    if (!sceneStillImage || selectedVariants.length === 0 || mutation.isPending)
      return

    await mutation.mutateAsync().catch(() => undefined)
  }

  return {
    burstError: mutation.error instanceof Error ? mutation.error.message : null,
    burstResult,
    burstStatusMessage,
    handleSceneStillUpload,
    isBurstLoading: mutation.isPending,
    resetBurstMutation: mutation.reset,
    runBurstShooting,
    sceneBrief,
    sceneStillFileName,
    sceneStillImage,
    setSceneBrief,
  }
}
