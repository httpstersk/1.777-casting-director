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
import { useCharacterSheetsActions } from "./use-character-sheets-queries"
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
 * Zero-subscription facade hook composing the studio action hooks for the
 * 11-step canvas pipeline. Every action reads live state lazily from the Jotai
 * store so `CastingStudioRoot` and `CanvasActionsProvider` never re-render on
 * keystrokes or streaming chunks.
 */
export function useCastingWorkflow() {
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const wardrobeAnalysis = useWardrobeAnalysis()
  const castingVariants = useCastingVariantsMutation({ wardrobeAnalysis })
  const extraCharacters = useExtraCharacters({ wardrobeAnalysis })
  const uploadedSheets = useUploadedCharacterSheets()
  const characterSheets = useCharacterSheetsActions()
  const characterVoices = useCharacterVoices()
  const videoSheets = useVideoSheets()
  const propSheets = usePropSheets()
  const cameraReport = useSceneCameraReport()
  const previz = usePreviz()
  const shotList = useShotList()
  const burstVideos = useBurstVideosMutation({
    ensureAllSelectedSheetsReady: characterSheets.ensureAllSelectedSheetsReady,
    onCancelSceneAnalysis: cameraReport.cancelCameraReport,
    onSceneImagesChanged: (sceneImages, threadId) =>
      void cameraReport.analyzeSceneImages({
        replaceExisting: true,
        sceneImages,
        threadId,
      }),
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
    addExtraCharacterWardrobeImages:
      extraCharacters.addExtraCharacterWardrobeImages,
    addExtraCharacters: extraCharacters.addExtraCharacters,
    addPropSheets: propSheets.addPropSheets,
    addSceneImages: burstVideos.addSceneImages,
    addSelfieImages: castingVariants.addSelfieImages,
    addUploadedCharacterSheets: uploadedSheets.addUploadedCharacterSheets,
    addWardrobeImages: castingVariants.addWardrobeImages,
    applyExtraCharacterWardrobe: extraCharacters.applyExtraCharacterWardrobe,
    buildPreviz: previz.buildPreviz,
    confirmCastAndProceedToScene: characterSheets.confirmCastAndProceedToScene,
    createNewThread: threadHistory.createNewThread,
    deleteThread: threadHistory.deleteThread,
    designCharacterVoices: videoSheets.designCharacterVoices,
    designMissingVoices: videoSheets.designMissingVoices,
    discussDirectorVideo: directorChat.discussDirectorVideo,
    dismissProposal: directorChat.dismissProposal,
    draftShotList: () => shotList.syncShotList({ immediate: true }),
    duplicatePrevizSetPiece: previz.duplicatePrevizSetPiece,
    enhanceCharacterVoice: characterVoices.enhanceVoice,
    focusStep: (stepId: Parameters<typeof requestCanvasFocus>[0]["stepId"]) =>
      requestCanvasFocus({ reason: "user", stepId }),
    generateAllVideoSheets: videoSheets.generateAllVideoSheets,
    generateCharacterVideoSheet: videoSheets.generateCharacterVideoSheet,
    handleSceneStillUpload: burstVideos.handleSceneStillUpload,
    reanalyzeSceneStill: cameraReport.reanalyzeSceneStill,
    reblockPreviz: previz.reblockPreviz,
    redoPreviz: previz.redoPreviz,
    removeCharacterVoice: characterVoices.removeVoice,
    removeDirectorChatAttachment: directorChat.removeAttachment,
    removeExtraCharacter: extraCharacters.removeExtraCharacter,
    removeExtraCharacterWardrobeImage:
      extraCharacters.removeExtraCharacterWardrobeImage,
    removePrevizSetPiece: previz.removePrevizSetPiece,
    removePropSheet: propSheets.removePropSheet,
    removeSceneImage: burstVideos.removeSceneImage,
    removeSelfieImage: castingVariants.removeSelfieImage,
    removeUploadedCharacterSheet: uploadedSheets.removeUploadedCharacterSheet,
    removeWardrobeImage: castingVariants.removeWardrobeImage,
    renameExtraCharacter: extraCharacters.renameExtraCharacter,
    renamePropSheet: propSheets.renamePropSheet,
    renameThread: threadHistory.renameThread,
    renameUploadedCharacterSheet: uploadedSheets.renameUploadedCharacterSheet,
    renderProposal: directorChat.renderProposal,
    replaceExtraCharacter: extraCharacters.replaceExtraCharacter,
    replacePropSheet: propSheets.replacePropSheet,
    replaceSceneImage: burstVideos.replaceSceneImage,
    replaceSelfieImage: castingVariants.replaceSelfieImage,
    replaceUploadedCharacterSheet: uploadedSheets.replaceUploadedCharacterSheet,
    resetPrevizWorld: previz.resetPrevizWorld,
    resetWorkflow: threadHistory.resetActiveThread,
    retryBurstFrames: burstVideos.retryBurstFrames,
    retryBurstVideo: burstVideos.retryBurstVideo,
    retryCastingVariant: castingVariants.retryCastingVariant,
    retryCharacterSheet: characterSheets.retryCharacterSheet,
    retryDirectorChatReply: directorChat.retryReply,
    retryDirectorVideo: directorVideos.retryDirectorVideo,
    retryPrevizAsset: previz.retryPrevizAsset,
    retryVoiceOption: videoSheets.retryVoiceOption,
    runBurstShooting: burstVideos.runBurstShooting,
    runCastingDirector: castingVariants.runCastingDirector,
    runDirectCast: castingVariants.runDirectCast,
    runDirector: directorVideos.runDirector,
    savePrevizSnapshot: previz.savePrevizSnapshot,
    selectThread: threadHistory.selectThread,
    selectVoiceOption: videoSheets.selectVoiceOption,
    sendDirectorChatMessage: directorChat.sendMessage,
    setCharacterPerformanceNotes: videoSheets.setCharacterPerformanceNotes,
    setCharacterVoiceAccent: videoSheets.setCharacterVoiceAccent,
    setDirectorBrief,
    setExtraCharacterWardrobeNotes:
      extraCharacters.setExtraCharacterWardrobeNotes,
    setPrevizBlockingCamera: previz.setPrevizBlockingCamera,
    setPrevizHighFidelity: previz.setPrevizHighFidelity,
    setPrevizObjectHidden: previz.setPrevizObjectHidden,
    setPrevizUseInBursts: previz.setPrevizUseInBursts,
    setPrimarySceneImage: burstVideos.setPrimarySceneImage,
    setPrimarySelfieImage: castingVariants.setPrimarySelfieImage,
    setSceneStyleBlend: burstVideos.setSceneStyleBlend,
    setWardrobeNotes: castingVariants.setWardrobeNotes,
    showAllPrevizObjects: previz.showAllPrevizObjects,
    stopDirectorChatReply: directorChat.stopReply,
    syncShotList: () => shotList.syncShotList(),
    toggleDirectorFrame: (imageUrl: string) => {
      directorVideos.toggleDirectorFrame(imageUrl)
      shotList.syncShotList()
    },
    toggleEnhancedCharacterVoice: characterVoices.toggleEnhancedVoice,
    togglePropSheetIncluded: propSheets.togglePropSheetIncluded,
    toggleVariantSelection: characterSheets.toggleVariantSelection,
    toggleVideoSheetUseInDirector: videoSheets.toggleVideoSheetUseInDirector,
    transformPrevizObject: previz.transformPrevizObject,
    undoPreviz: previz.undoPreviz,
    uploadCharacterVoice: characterVoices.uploadVoice,
    upscaleBurstVideo: burstVideos.upscaleBurstVideo,
    upscaleCharacterVideoSheet: videoSheets.upscaleCharacterVideoSheet,
    upscaleDirectorVideo: directorVideos.upscaleDirectorVideo,
  }
}
