"use client"

import { getDefaultStore, useSetAtom } from "jotai"

import {
  directorBriefAtom,
  isStoryboardDisabledAtom,
  requestCanvasFocusAtom,
} from "@/lib/atoms"

import { useBurstVideosMutation } from "./use-burst-videos-mutation"
import { useCastingThreads } from "./use-casting-threads"
import { useCastingVariantsMutation } from "./use-casting-variants-mutation"
import { useCharacterSheetsQueries } from "./use-character-sheets-queries"
import { useCharacterVoices } from "./use-character-voices"
import { useDirectorChat } from "./use-director-chat"
import { useDirectorVideosMutation } from "./use-director-videos-mutation"
import { useExtraCharacters } from "./use-extra-characters"
import { usePreviz } from "./use-previz"
import { usePropSheets } from "./use-prop-sheets"
import { useSceneCameraReport } from "./use-scene-camera-report"
import { useShotList } from "./use-shot-list"
import { useUploadedCharacterSheets } from "./use-uploaded-character-sheets"
import { useVideoSheets } from "./use-video-sheets"
import { useWardrobeAnalysis } from "./use-wardrobe-analysis"

/**
 * Facade hook composing the modular TanStack Query, streaming NDJSON, and IndexedDB
 * thread hooks for the 11-step canvas pipeline:
 * - {@link useCastingThreads} (IndexedDB multi-thread history & local media lifecycle)
 * - {@link useCastingVariantsMutation} (Step 01 Reference & Step 03 Casting)
 * - {@link useExtraCharacters} (Step 01 additional characters)
 * - {@link usePropSheets} (Step 02 Props)
 * - {@link useCharacterSheetsQueries} (Step 04 Character Sheets)
 * - {@link useCharacterVoices} (Step 04/05 character voices, sent with every Epic Director render)
 * - {@link useVideoSheets} (Step 05 Voice Design via Seed Audio 1.5 & 10s Character Video Sheets)
 * - {@link usePreviz} (Step 07 Previz)
 * - {@link useBurstVideosMutation} (Step 06 Scene & Step 08 Bursts)
 * - {@link useSceneCameraReport} (Step 06 scene still camera read, shown in Step 11)
 * - {@link useShotList} (Step 10 Shot List Planner)
 * - {@link useDirectorVideosMutation} (Step 11 Epic Director)
 * - {@link useDirectorChat} (Step 11 chat with the Epic Director and its revision takes)
 */
export function useCastingWorkflow() {
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const wardrobeAnalysis = useWardrobeAnalysis()
  const castingVariants = useCastingVariantsMutation({ wardrobeAnalysis })
  const extraCharacters = useExtraCharacters({ wardrobeAnalysis })
  const uploadedSheets = useUploadedCharacterSheets()
  const characterSheets = useCharacterSheetsQueries()
  const characterVoices = useCharacterVoices()
  const videoSheets = useVideoSheets()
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
    selectedCastCount: characterSheets.selectedCastCount,
  })
  const directorVideos = useDirectorVideosMutation()
  const directorChat = useDirectorChat()
  const threadHistory = useCastingThreads({
    abortThreadRuns: (threadId) => {
      castingVariants.resetCastingMutation(threadId)
      burstVideos.resetBurstMutation(threadId)
      directorVideos.resetDirectorMutation(threadId)
      previz.abortPrevizRuns(threadId)
      videoSheets.abortVideoSheetRuns(threadId)
      characterVoices.abortVoiceRuns(threadId)
    },
    cancelCameraReport: cameraReport.cancelCameraReport,
    cancelShotList: shotList.cancelShotList,
    cancelWardrobeAnalysis: () => wardrobeAnalysis.cancelWardrobeAnalysis(),
    resetDirectorChat: directorChat.resetDirectorChat,
  })

  /** Writes the Director brief; a written brief turns the storyboard off and clearing it turns it back on. */
  function setDirectorBrief(value: string) {
    const store = getDefaultStore()
    const wasDisabled = store.get(isStoryboardDisabledAtom)
    store.set(directorBriefAtom, value)
    const isDisabled = store.get(isStoryboardDisabledAtom)
    if (isDisabled === wasDisabled) return
    if (isDisabled) shotList.cancelShotList()
    else shotList.syncShotList()
  }

  return {
    activeThreadId: threadHistory.activeThreadId,
    addExtraCharacterWardrobeImages:
      extraCharacters.addExtraCharacterWardrobeImages,
    addExtraCharacters: extraCharacters.addExtraCharacters,
    addPropSheets: propSheets.addPropSheets,
    addSelfieImages: castingVariants.addSelfieImages,
    addUploadedCharacterSheets: uploadedSheets.addUploadedCharacterSheets,
    addWardrobeImages: castingVariants.addWardrobeImages,
    applyExtraCharacterWardrobe: extraCharacters.applyExtraCharacterWardrobe,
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
    designCharacterVoices: videoSheets.designCharacterVoices,
    designMissingVoices: videoSheets.designMissingVoices,
    enhanceCharacterVoice: characterVoices.enhanceVoice,
    discussDirectorVideo: directorChat.discussDirectorVideo,
    duplicatePrevizSetPiece: previz.duplicatePrevizSetPiece,
    draftShotList: () => shotList.syncShotList({ immediate: true }),
    dismissProposal: directorChat.dismissProposal,
    focusStep: (stepId: Parameters<typeof requestCanvasFocus>[0]["stepId"]) =>
      requestCanvasFocus({ reason: "user", stepId }),
    generateAllVideoSheets: videoSheets.generateAllVideoSheets,
    generateCharacterVideoSheet: videoSheets.generateCharacterVideoSheet,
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
    removeCharacterVoice: characterVoices.removeVoice,
    removeExtraCharacter: extraCharacters.removeExtraCharacter,
    removeExtraCharacterWardrobeImage:
      extraCharacters.removeExtraCharacterWardrobeImage,
    removePropSheet: propSheets.removePropSheet,
    removeSelfieImage: castingVariants.removeSelfieImage,
    removeUploadedCharacterSheet: uploadedSheets.removeUploadedCharacterSheet,
    removeWardrobeImage: castingVariants.removeWardrobeImage,
    renameExtraCharacter: extraCharacters.renameExtraCharacter,
    renamePropSheet: propSheets.renamePropSheet,
    renameThread: threadHistory.renameThread,
    renameUploadedCharacterSheet: uploadedSheets.renameUploadedCharacterSheet,
    replaceExtraCharacter: extraCharacters.replaceExtraCharacter,
    replacePropSheet: propSheets.replacePropSheet,
    replaceSelfieImage: castingVariants.replaceSelfieImage,
    replaceUploadedCharacterSheet: uploadedSheets.replaceUploadedCharacterSheet,
    renderProposal: directorChat.renderProposal,
    redoPreviz: previz.redoPreviz,
    removePrevizSetPiece: previz.removePrevizSetPiece,
    resetPrevizWorld: previz.resetPrevizWorld,
    resetWorkflow: threadHistory.resetActiveThread,
    retryDirectorChatReply: directorChat.retryReply,
    retryPrevizAsset: previz.retryPrevizAsset,
    retryBurstFrames: burstVideos.retryBurstFrames,
    retryBurstVideo: burstVideos.retryBurstVideo,
    retryCastingVariant: castingVariants.retryCastingVariant,
    retryCharacterSheet: characterSheets.retryCharacterSheet,
    retryDirectorVideo: directorVideos.retryDirectorVideo,
    retryVoiceOption: videoSheets.retryVoiceOption,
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
    selectVoiceOption: videoSheets.selectVoiceOption,
    selfieFileName: castingVariants.selfieFileName,
    selfieImage: castingVariants.selfieImage,
    selfieImages: castingVariants.selfieImages,
    savePrevizSnapshot: previz.savePrevizSnapshot,
    sendDirectorChatMessage: directorChat.sendMessage,
    setCharacterPerformanceNotes: videoSheets.setCharacterPerformanceNotes,
    setCharacterVoiceAccent: videoSheets.setCharacterVoiceAccent,
    setPrevizBlockingCamera: previz.setPrevizBlockingCamera,
    setPrevizHighFidelity: previz.setPrevizHighFidelity,
    setPrevizObjectHidden: previz.setPrevizObjectHidden,
    showAllPrevizObjects: previz.showAllPrevizObjects,
    transformPrevizObject: previz.transformPrevizObject,
    undoPreviz: previz.undoPreviz,
    setPrevizUseInBursts: previz.setPrevizUseInBursts,
    setDirectorBrief,
    setExtraCharacterWardrobeNotes:
      extraCharacters.setExtraCharacterWardrobeNotes,
    setPrimarySelfieImage: castingVariants.setPrimarySelfieImage,
    setSceneBrief: burstVideos.setSceneBrief,
    setSteeringNotes: castingVariants.setSteeringNotes,
    setWardrobeNotes: castingVariants.setWardrobeNotes,
    steeringNotes: castingVariants.steeringNotes,
    stopDirectorChatReply: directorChat.stopReply,
    threads: threadHistory.threads,
    togglePropSheetIncluded: propSheets.togglePropSheetIncluded,
    syncShotList: () => shotList.syncShotList(),
    toggleDirectorFrame: (imageUrl: string) => {
      directorVideos.toggleDirectorFrame(imageUrl)
      shotList.syncShotList()
    },
    toggleEnhancedCharacterVoice: characterVoices.toggleEnhancedVoice,
    toggleVariantSelection: characterSheets.toggleVariantSelection,
    toggleVideoSheetUseInDirector: videoSheets.toggleVideoSheetUseInDirector,
    uploadCharacterVoice: characterVoices.uploadVoice,
    upscaleBurstVideo: burstVideos.upscaleBurstVideo,
    upscaleCharacterVideoSheet: videoSheets.upscaleCharacterVideoSheet,
    upscaleDirectorVideo: directorVideos.upscaleDirectorVideo,
  }
}
