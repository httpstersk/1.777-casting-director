"use client"

import {
  CanvasActionsProvider,
  type CanvasActionsContextValue,
} from "@/components/canvas/canvas-actions-context"
import { CanvasTopBar } from "@/components/canvas/canvas-top-bar"
import { StudioCanvas } from "@/components/canvas/studio-canvas"
import { useCastingWorkflow } from "@/hooks/use-casting-workflow"
import { DEFAULT_THREAD_TITLE } from "@/lib/storage"

import { DirectorChatSidebar } from "./director-chat/director-chat-sidebar"
import { StudioGuideController } from "./studio-guide/studio-guide-controller"
import { StudioShellRoot } from "./studio-shell"
import { ThreadsSidebar } from "./threads-sidebar/threads-sidebar"

/** CSS selector matching every burst monitor `<video>` currently mounted on the canvas. */
const BURST_MONITOR_VIDEO_SELECTOR = 'video[data-burst-monitor="true"]'

/** Returns every burst monitor `<video>` element currently mounted on the canvas. */
function queryBurstMonitorVideos(): NodeListOf<HTMLVideoElement> {
  return document.querySelectorAll<HTMLVideoElement>(
    BURST_MONITOR_VIDEO_SELECTOR
  )
}

/**
 * Main interactive studio workspace orchestrating all 10 step groups of the
 * Face Variation Casting Director, Burst Shooting Director, and Epic Director pipeline on a
 * full-bleed React Flow canvas, with IndexedDB multi-thread history in the sidebar.
 */
export function CastingStudioRoot() {
  const {
    activeThreadId,
    addExtraCharacterWardrobeImages,
    addExtraCharacters,
    addPropSheets,
    addSelfieImages,
    addUploadedCharacterSheets,
    addWardrobeImages,
    applyExtraCharacterWardrobe,
    buildPreviz,
    confirmCastAndProceedToScene,
    createNewThread,
    deleteThread,
    designCharacterVoices,
    designMissingVoices,
    discussDirectorVideo,
    dismissProposal,
    draftShotList,
    duplicatePrevizSetPiece,
    enhanceCharacterVoice,
    focusStep,
    generateAllVideoSheets,
    generateCharacterVideoSheet,
    handleSceneStillUpload,
    handleSelfieUpload,
    isThreadsHydrated,
    reanalyzeSceneStill,
    reblockPreviz,
    redoPreviz,
    removeCharacterVoice,
    removeDirectorChatAttachment,
    removeExtraCharacter,
    removeExtraCharacterWardrobeImage,
    removePrevizSetPiece,
    removePropSheet,
    removeSelfieImage,
    removeUploadedCharacterSheet,
    removeWardrobeImage,
    renameExtraCharacter,
    renamePropSheet,
    renameThread,
    renameUploadedCharacterSheet,
    renderProposal,
    replaceExtraCharacter,
    replacePropSheet,
    replaceSelfieImage,
    replaceUploadedCharacterSheet,
    resetPrevizWorld,
    resetWorkflow,
    retryDirectorChatReply,
    retryBurstFrames,
    retryBurstVideo,
    retryCastingVariant,
    retryCharacterSheet,
    retryDirectorVideo,
    retryPrevizAsset,
    retryVoiceOption,
    runBurstShooting,
    runCastingDirector,
    runDirectCast,
    runDirector,
    savePrevizSnapshot,
    selectThread,
    selectVoiceOption,
    setCharacterPerformanceNotes,
    setCharacterVoiceAccent,
    setPrevizBlockingCamera,
    setPrevizHighFidelity,
    setPrevizObjectHidden,
    setPrevizUseInBursts,
    sendDirectorChatMessage,
    setDirectorBrief,
    setExtraCharacterWardrobeNotes,
    setPrimarySelfieImage,
    setWardrobeNotes,
    showAllPrevizObjects,
    stopDirectorChatReply,
    syncShotList,
    threads,
    toggleDirectorFrame,
    toggleEnhancedCharacterVoice,
    togglePropSheetIncluded,
    toggleVariantSelection,
    toggleVideoSheetUseInDirector,
    transformPrevizObject,
    undoPreviz,
    uploadCharacterVoice,
    upscaleBurstVideo,
    upscaleCharacterVideoSheet,
    upscaleDirectorVideo,
  } = useCastingWorkflow()

  const activeThreadTitle =
    threads.find((thread) => thread.id === activeThreadId)?.title ??
    DEFAULT_THREAD_TITLE

  const hasExistingWork = threads.some(
    (thread) =>
      Boolean(thread.selfieImage) ||
      Boolean(thread.sceneStillImage) ||
      Boolean(thread.castingRun) ||
      Boolean(thread.burstRun) ||
      Boolean(thread.directorRun) ||
      thread.uploadedCharacterSheets.length > 0 ||
      Object.keys(thread.characterVideoSheets).length > 0 ||
      Object.keys(thread.voiceAuditions).length > 0
  )

  function playAllBursts() {
    queryBurstMonitorVideos().forEach((video) => {
      video.currentTime = 0
      void video.play().catch(() => undefined)
    })
  }

  function pauseAllBursts() {
    queryBurstMonitorVideos().forEach((video) => {
      video.pause()
    })
  }

  const actionsContextValue: CanvasActionsContextValue = {
    addExtraCharacterWardrobeImages,
    addExtraCharacters,
    addPropSheets,
    addSelfieImages,
    addUploadedCharacterSheets,
    addWardrobeImages,
    applyExtraCharacterWardrobe,
    buildPreviz,
    confirmCastAndProceedToScene,
    designCharacterVoices,
    designMissingVoices,
    discussDirectorVideo,
    draftShotList,
    duplicatePrevizSetPiece,
    enhanceCharacterVoice,
    focusStep,
    generateAllVideoSheets,
    generateCharacterVideoSheet,
    handleSceneStillUpload,
    handleSelfieUpload,
    pauseAllBursts,
    playAllBursts,
    reanalyzeSceneStill,
    reblockPreviz,
    redoPreviz,
    removeCharacterVoice,
    removeExtraCharacter,
    removeExtraCharacterWardrobeImage,
    removePrevizSetPiece,
    removePropSheet,
    removeSelfieImage,
    removeUploadedCharacterSheet,
    removeWardrobeImage,
    renameExtraCharacter,
    renamePropSheet,
    renameUploadedCharacterSheet,
    replaceExtraCharacter,
    replacePropSheet,
    replaceSelfieImage,
    replaceUploadedCharacterSheet,
    resetPrevizWorld,
    retryBurstFrames,
    retryBurstVideo,
    retryCastingVariant,
    retryCharacterSheet,
    retryDirectorVideo,
    retryPrevizAsset,
    retryVoiceOption,
    runBurstShooting,
    runCastingDirector,
    runDirectCast,
    runDirector,
    savePrevizSnapshot,
    selectVoiceOption,
    setCharacterPerformanceNotes,
    setCharacterVoiceAccent,
    setDirectorBrief,
    setExtraCharacterWardrobeNotes,
    setPrevizBlockingCamera,
    setPrevizHighFidelity,
    setPrevizObjectHidden,
    setPrevizUseInBursts,
    setPrimarySelfieImage,
    setWardrobeNotes,
    showAllPrevizObjects,
    syncShotList,
    toggleDirectorFrame,
    toggleEnhancedCharacterVoice,
    togglePropSheetIncluded,
    toggleVariantSelection,
    toggleVideoSheetUseInDirector,
    transformPrevizObject,
    undoPreviz,
    uploadCharacterVoice,
    upscaleBurstVideo,
    upscaleCharacterVideoSheet,
    upscaleDirectorVideo,
  }

  return (
    <StudioShellRoot
      rightSidebar={
        <DirectorChatSidebar
          onDismissProposal={dismissProposal}
          onRemoveAttachment={removeDirectorChatAttachment}
          onRenderProposal={renderProposal}
          onRetryReply={retryDirectorChatReply}
          onSendMessage={sendDirectorChatMessage}
          onStopReply={stopDirectorChatReply}
        />
      }
      sidebar={
        <ThreadsSidebar.Root
          activeThreadId={activeThreadId}
          isHydrated={isThreadsHydrated}
          onCreateThread={createNewThread}
          onDeleteThread={deleteThread}
          onRenameThread={renameThread}
          onSelectThread={selectThread}
          threads={threads}
        />
      }
    >
      <CanvasActionsProvider value={actionsContextValue}>
        <CanvasTopBar
          activeThreadTitle={activeThreadTitle}
          onCreateThread={createNewThread}
          onFocusStep={focusStep}
          onReset={resetWorkflow}
        />

        <StudioGuideController
          hasExistingWork={hasExistingWork}
          isHydrated={isThreadsHydrated}
          onFocusStep={focusStep}
        />

        <StudioCanvas />
      </CanvasActionsProvider>
    </StudioShellRoot>
  )
}
