"use client"

import { useAtom, useSetAtom } from "jotai"

import { inspectedMediaAtom, workflowStageAtom } from "@/lib/atoms"

import { useBurstVideosMutation } from "./use-burst-videos-mutation"
import { useCastingThreads } from "./use-casting-threads"
import { useCastingVariantsMutation } from "./use-casting-variants-mutation"
import { useCharacterSheetsQueries } from "./use-character-sheets-queries"

/**
 * Facade hook composing the modular TanStack Query and IndexedDB thread hooks
 * for all 6 steps of the agentic casting and burst shooting workflow:
 * - {@link useCastingThreads} (IndexedDB multi-thread history & local media lifecycle)
 * - {@link useCastingVariantsMutation} (Steps 1 & 2)
 * - {@link useCharacterSheetsQueries} (Steps 3 & 5)
 * - {@link useBurstVideosMutation} (Steps 4 & 6)
 */
export function useCastingWorkflow() {
  const [workflowStage, setWorkflowStage] = useAtom(workflowStageAtom)
  const setInspectedMedia = useSetAtom(inspectedMediaAtom)

  const castingVariants = useCastingVariantsMutation()
  const characterSheets = useCharacterSheetsQueries()
  const burstVideos = useBurstVideosMutation({
    ensureAllSelectedSheetsReady: characterSheets.ensureAllSelectedSheetsReady,
    selectedVariants: characterSheets.selectedVariants,
  })
  const threadHistory = useCastingThreads({
    resetBurstMutation: burstVideos.resetBurstMutation,
    resetCastingMutation: castingVariants.resetCastingMutation,
  })

  return {
    activeThreadId: threadHistory.activeThreadId,
    burstError: burstVideos.burstError,
    burstResult: burstVideos.burstResult,
    burstStatusMessage: burstVideos.burstStatusMessage,
    castingError: castingVariants.castingError,
    castingResult: castingVariants.castingResult,
    characterSheetsMap: characterSheets.characterSheetsMap,
    characterSheetsProgress: characterSheets.characterSheetsProgress,
    confirmCastAndProceedToScene: characterSheets.confirmCastAndProceedToScene,
    createNewThread: threadHistory.createNewThread,
    deleteThread: threadHistory.deleteThread,
    handleSceneStillUpload: burstVideos.handleSceneStillUpload,
    handleSelfieUpload: castingVariants.handleSelfieUpload,
    isBurstLoading: burstVideos.isBurstLoading,
    isCastingLoading: castingVariants.isCastingLoading,
    isThreadsHydrated: threadHistory.isThreadsHydrated,
    openLightbox: setInspectedMedia,
    renameThread: threadHistory.renameThread,
    resetWorkflow: threadHistory.resetActiveThread,
    retryCharacterSheet: characterSheets.retryCharacterSheet,
    runBurstShooting: burstVideos.runBurstShooting,
    runCastingDirector: castingVariants.runCastingDirector,
    sceneBrief: burstVideos.sceneBrief,
    sceneStillFileName: burstVideos.sceneStillFileName,
    sceneStillImage: burstVideos.sceneStillImage,
    selectedCharacterSheets: characterSheets.selectedCharacterSheets,
    selectedVariantNumbers: characterSheets.selectedVariantNumbers,
    selectedVariants: characterSheets.selectedVariants,
    selectThread: threadHistory.selectThread,
    selfieFileName: castingVariants.selfieFileName,
    selfieImage: castingVariants.selfieImage,
    setSceneBrief: burstVideos.setSceneBrief,
    setSteeringNotes: castingVariants.setSteeringNotes,
    setWorkflowStage,
    steeringNotes: castingVariants.steeringNotes,
    threads: threadHistory.threads,
    toggleVariantSelection: characterSheets.toggleVariantSelection,
    workflowStage,
  }
}
