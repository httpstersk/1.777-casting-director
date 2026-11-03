"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useAtom, useSetAtom } from "jotai"

import { castingQueryKeys } from "@/lib/api"
import {
  burstResultAtom,
  burstStatusMessageAtom,
  castingResultAtom,
  inspectedMediaAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
  workflowStageAtom,
} from "@/lib/atoms"

import { useBurstVideosMutation } from "./use-burst-videos-mutation"
import { useCastingVariantsMutation } from "./use-casting-variants-mutation"
import { useCharacterSheetsQueries } from "./use-character-sheets-queries"

/**
 * Facade hook composing the modular TanStack Query hooks for all 6 steps of the
 * agentic casting and burst shooting workflow:
 * - {@link useCastingVariantsMutation} (Steps 1 & 2)
 * - {@link useCharacterSheetsQueries} (Steps 3 & 5)
 * - {@link useBurstVideosMutation} (Steps 4 & 6)
 */
export function useCastingWorkflow() {
  const queryClient = useQueryClient()
  const [workflowStage, setWorkflowStage] = useAtom(workflowStageAtom)
  const setSelfieImage = useSetAtom(selfieImageAtom)
  const setSelfieFileName = useSetAtom(selfieFileNameAtom)
  const setSteeringNotes = useSetAtom(steeringNotesAtom)
  const setCastingResult = useSetAtom(castingResultAtom)
  const setSelectedVariantNumbers = useSetAtom(selectedVariantNumbersAtom)
  const setSceneStillImage = useSetAtom(sceneStillImageAtom)
  const setSceneStillFileName = useSetAtom(sceneStillFileNameAtom)
  const setSceneBrief = useSetAtom(sceneBriefAtom)
  const setBurstResult = useSetAtom(burstResultAtom)
  const setBurstStatusMessage = useSetAtom(burstStatusMessageAtom)
  const setInspectedMedia = useSetAtom(inspectedMediaAtom)

  const castingVariants = useCastingVariantsMutation()
  const characterSheets = useCharacterSheetsQueries()
  const burstVideos = useBurstVideosMutation({
    ensureAllSelectedSheetsReady: characterSheets.ensureAllSelectedSheetsReady,
    selectedVariants: characterSheets.selectedVariants,
  })

  /**
   * Resets the entire studio session and clears cached character sheet queries.
   */
  function resetWorkflow(): void {
    queryClient.removeQueries({
      queryKey: castingQueryKeys.characterSheets(),
    })
    castingVariants.resetCastingMutation()
    burstVideos.resetBurstMutation()
    setWorkflowStage("selfie")
    setSelfieImage(null)
    setSelfieFileName(null)
    setSteeringNotes("")
    setCastingResult(null)
    setSelectedVariantNumbers([])
    setSceneStillImage(null)
    setSceneStillFileName(null)
    setSceneBrief("")
    setBurstResult(null)
    setBurstStatusMessage(null)
    setInspectedMedia(null)
  }

  return {
    burstError: burstVideos.burstError,
    burstResult: burstVideos.burstResult,
    burstStatusMessage: burstVideos.burstStatusMessage,
    castingError: castingVariants.castingError,
    castingResult: castingVariants.castingResult,
    characterSheetsMap: characterSheets.characterSheetsMap,
    characterSheetsProgress: characterSheets.characterSheetsProgress,
    confirmCastAndProceedToScene: characterSheets.confirmCastAndProceedToScene,
    handleSceneStillUpload: burstVideos.handleSceneStillUpload,
    handleSelfieUpload: castingVariants.handleSelfieUpload,
    isBurstLoading: burstVideos.isBurstLoading,
    isCastingLoading: castingVariants.isCastingLoading,
    openLightbox: setInspectedMedia,
    resetWorkflow,
    retryCharacterSheet: characterSheets.retryCharacterSheet,
    runBurstShooting: burstVideos.runBurstShooting,
    runCastingDirector: castingVariants.runCastingDirector,
    sceneBrief: burstVideos.sceneBrief,
    sceneStillFileName: burstVideos.sceneStillFileName,
    sceneStillImage: burstVideos.sceneStillImage,
    selectedCharacterSheets: characterSheets.selectedCharacterSheets,
    selectedVariantNumbers: characterSheets.selectedVariantNumbers,
    selectedVariants: characterSheets.selectedVariants,
    selfieFileName: castingVariants.selfieFileName,
    selfieImage: castingVariants.selfieImage,
    setSceneBrief: burstVideos.setSceneBrief,
    setSteeringNotes: castingVariants.setSteeringNotes,
    setWorkflowStage,
    steeringNotes: castingVariants.steeringNotes,
    toggleVariantSelection: characterSheets.toggleVariantSelection,
    workflowStage,
  }
}
