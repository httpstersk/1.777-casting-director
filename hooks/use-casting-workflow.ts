"use client"

import { useSetAtom } from "jotai"

import { requestCanvasFocusAtom } from "@/lib/atoms"

import { useBurstVideosMutation } from "./use-burst-videos-mutation"
import { useCastingThreads } from "./use-casting-threads"
import { useCastingVariantsMutation } from "./use-casting-variants-mutation"
import { useCharacterSheetsQueries } from "./use-character-sheets-queries"
import { useDirectorChat } from "./use-director-chat"
import { useDirectorVideosMutation } from "./use-director-videos-mutation"
import { useExtraCharacters } from "./use-extra-characters"
import { usePreviz } from "./use-previz"
import { usePropSheets } from "./use-prop-sheets"
import { useSceneCameraReport } from "./use-scene-camera-report"
import { useShotList } from "./use-shot-list"

/**
 * Facade hook composing the modular TanStack Query, streaming NDJSON, and IndexedDB
 * thread hooks for the 10-step canvas pipeline:
 * - {@link useCastingThreads} (IndexedDB multi-thread history & local media lifecycle)
 * - {@link useCastingVariantsMutation} (Step 01 Reference & Step 02 Casting)
 * - {@link useExtraCharacters} (Step 01 additional characters)
 * - {@link useCharacterSheetsQueries} (Step 03 Character Sheets)
 * - {@link usePropSheets} (Step 05 Props)
 * - {@link usePreviz} (Step 06 Previz)
 * - {@link useBurstVideosMutation} (Step 04 Scene & Step 07 Bursts)
 * - {@link useSceneCameraReport} (Step 04 scene still camera read, shown in Step 10)
 * - {@link useShotList} (Step 09 Shot List Planner)
 * - {@link useDirectorVideosMutation} (Step 10 Epic Director)
 * - {@link useDirectorChat} (Step 10 chat with the Epic Director and its revision takes)
 */
export function useCastingWorkflow() {
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const castingVariants = useCastingVariantsMutation()
  const extraCharacters = useExtraCharacters()
  const characterSheets = useCharacterSheetsQueries()
  const propSheets = usePropSheets()
  const cameraReport = useSceneCameraReport()
  const previz = usePreviz()
  const shotList = useShotList()
  const burstVideos = useBurstVideosMutation({
    ensureAllSelectedSheetsReady: characterSheets.ensureAllSelectedSheetsReady,
    onSceneStillUploaded: (sceneStill, threadId) =>
      void cameraReport.analyzeSceneStill({
        replaceExisting: true,
        sceneStill,
        threadId,
      }),
    propSheets: propSheets.propSheets,
    selectedVariants: characterSheets.selectedVariants,
  })
  const directorVideos = useDirectorVideosMutation()
  const directorChat = useDirectorChat()
  const threadHistory = useCastingThreads({
    cancelCameraReport: cameraReport.cancelCameraReport,
    cancelPreviz: previz.cancelPreviz,
    cancelShotList: shotList.cancelShotList,
    resetBurstMutation: burstVideos.resetBurstMutation,
    resetCastingMutation: castingVariants.resetCastingMutation,
    resetDirectorChat: directorChat.resetDirectorChat,
    resetDirectorMutation: directorVideos.resetDirectorMutation,
  })

  return {
    activeThreadId: threadHistory.activeThreadId,
    addExtraCharacters: extraCharacters.addExtraCharacters,
    addPropSheets: propSheets.addPropSheets,
    burstError: burstVideos.burstError,
    burstRun: burstVideos.burstRun,
    burstStatusMessage: burstVideos.burstStatusMessage,
    buildPreviz: previz.buildPreviz,
    castingError: castingVariants.castingError,
    castingRun: castingVariants.castingRun,
    characterSheetsMap: characterSheets.characterSheetsMap,
    characterSheetsProgress: characterSheets.characterSheetsProgress,
    confirmCastAndProceedToScene: characterSheets.confirmCastAndProceedToScene,
    createNewThread: threadHistory.createNewThread,
    deleteThread: threadHistory.deleteThread,
    discussDirectorVideo: directorChat.discussDirectorVideo,
    editPrevizItem: previz.editPrevizItem,
    draftShotList: () => shotList.syncShotList({ immediate: true }),
    dismissProposal: directorChat.dismissProposal,
    focusStep: (stepId: Parameters<typeof requestCanvasFocus>[0]["stepId"]) =>
      requestCanvasFocus({ reason: "user", stepId }),
    handleSceneStillUpload: burstVideos.handleSceneStillUpload,
    handleSelfieUpload: castingVariants.handleSelfieUpload,
    isBurstLoading: burstVideos.isBurstLoading,
    isCastingLoading: castingVariants.isCastingLoading,
    isDirectorLoading: directorVideos.isDirectorLoading,
    isThreadsHydrated: threadHistory.isThreadsHydrated,
    propSheets: propSheets.propSheets,
    reanalyzeSceneStill: cameraReport.reanalyzeSceneStill,
    reblockPreviz: previz.reblockPreviz,
    removeDirectorChatAttachment: directorChat.removeAttachment,
    removeExtraCharacter: extraCharacters.removeExtraCharacter,
    removePropSheet: propSheets.removePropSheet,
    renameExtraCharacter: extraCharacters.renameExtraCharacter,
    renamePropSheet: propSheets.renamePropSheet,
    renameThread: threadHistory.renameThread,
    replaceExtraCharacter: extraCharacters.replaceExtraCharacter,
    replacePropSheet: propSheets.replacePropSheet,
    renderProposal: directorChat.renderProposal,
    resetPrevizEdits: previz.resetPrevizEdits,
    resetWorkflow: threadHistory.resetActiveThread,
    retryDirectorChatReply: directorChat.retryReply,
    retryPrevizAsset: previz.retryPrevizAsset,
    retryBurstFrames: burstVideos.retryBurstFrames,
    retryBurstVideo: burstVideos.retryBurstVideo,
    retryCastingVariant: castingVariants.retryCastingVariant,
    retryCharacterSheet: characterSheets.retryCharacterSheet,
    retryDirectorVideo: directorVideos.retryDirectorVideo,
    runBurstShooting: burstVideos.runBurstShooting,
    runCastingDirector: castingVariants.runCastingDirector,
    runDirectCast: castingVariants.runDirectCast,
    runDirector: directorVideos.runDirector,
    sceneBrief: burstVideos.sceneBrief,
    sceneStillFileName: burstVideos.sceneStillFileName,
    sceneStillImage: burstVideos.sceneStillImage,
    selectedCharacterSheets: characterSheets.selectedCharacterSheets,
    selectedVariantNumbers: characterSheets.selectedVariantNumbers,
    selectedVariants: characterSheets.selectedVariants,
    selectThread: threadHistory.selectThread,
    selfieFileName: castingVariants.selfieFileName,
    selfieImage: castingVariants.selfieImage,
    savePrevizSnapshot: previz.savePrevizSnapshot,
    sendDirectorChatMessage: directorChat.sendMessage,
    setPrevizBlockingCamera: previz.setPrevizBlockingCamera,
    setPrevizUseInBursts: previz.setPrevizUseInBursts,
    setSceneBrief: burstVideos.setSceneBrief,
    setSteeringNotes: castingVariants.setSteeringNotes,
    steeringNotes: castingVariants.steeringNotes,
    stopDirectorChatReply: directorChat.stopReply,
    threads: threadHistory.threads,
    togglePropSheetIncluded: propSheets.togglePropSheetIncluded,
    syncShotList: () => shotList.syncShotList(),
    toggleDirectorFrame: (imageUrl: string) => {
      directorVideos.toggleDirectorFrame(imageUrl)
      shotList.syncShotList()
    },
    toggleVariantSelection: characterSheets.toggleVariantSelection,
    upscaleDirectorVideo: directorVideos.upscaleDirectorVideo,
  }
}
