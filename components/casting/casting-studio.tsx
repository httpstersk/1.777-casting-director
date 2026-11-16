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
    addExtraCharacters,
    addPropSheets,
    buildPreviz,
    buildWorld,
    buildWorldMesh,
    confirmCastAndProceedToScene,
    createNewThread,
    deleteThread,
    discussDirectorVideo,
    dismissProposal,
    dismissWorldMeshFailure,
    draftShotList,
    duplicatePrevizSetPiece,
    focusStep,
    generateWorldViews,
    handleSceneStillUpload,
    handleSelfieUpload,
    isThreadsHydrated,
    reanalyzeSceneStill,
    reblockPreviz,
    redoPreviz,
    removeCharacterVoice,
    removeDirectorChatAttachment,
    removeExtraCharacter,
    removePrevizSetPiece,
    removePropSheet,
    renameExtraCharacter,
    renamePropSheet,
    renameThread,
    renderProposal,
    replaceExtraCharacter,
    replacePropSheet,
    resetPrevizWorld,
    resetWorkflow,
    retryDirectorChatReply,
    retryBurstFrames,
    retryBurstVideo,
    retryCastingVariant,
    retryCharacterSheet,
    retryDirectorVideo,
    retryPrevizAsset,
    retryWorld,
    runBurstShooting,
    runCastingDirector,
    runDirectCast,
    runDirector,
    savePrevizSnapshot,
    selectThread,
    setWorldMatchStill,
    setWorldRefined,
    setWorldViewExcluded,
    setPrevizBlockingCamera,
    setPrevizHighFidelity,
    setPrevizObjectHidden,
    setPrevizUseInBursts,
    sendDirectorChatMessage,
    setDirectorBrief,
    showAllPrevizObjects,
    stopDirectorChatReply,
    syncShotList,
    threads,
    toggleDirectorFrame,
    togglePropSheetIncluded,
    toggleVariantSelection,
    transformPrevizObject,
    undoPreviz,
    uploadCharacterVoice,
    upscaleDirectorVideo,
  } = useCastingWorkflow()

  const activeThreadTitle =
    threads.find((thread) => thread.id === activeThreadId)?.title ??
    DEFAULT_THREAD_TITLE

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
    addExtraCharacters,
    addPropSheets,
    buildPreviz,
    buildWorld,
    buildWorldMesh,
    confirmCastAndProceedToScene,
    discussDirectorVideo,
    dismissWorldMeshFailure,
    draftShotList,
    duplicatePrevizSetPiece,
    focusStep,
    generateWorldViews,
    handleSceneStillUpload,
    handleSelfieUpload,
    pauseAllBursts,
    playAllBursts,
    reanalyzeSceneStill,
    reblockPreviz,
    redoPreviz,
    removeCharacterVoice,
    removeExtraCharacter,
    removePrevizSetPiece,
    removePropSheet,
    renameExtraCharacter,
    renamePropSheet,
    replaceExtraCharacter,
    replacePropSheet,
    resetPrevizWorld,
    retryBurstFrames,
    retryBurstVideo,
    retryCastingVariant,
    retryCharacterSheet,
    retryDirectorVideo,
    retryPrevizAsset,
    retryWorld,
    runBurstShooting,
    runCastingDirector,
    runDirectCast,
    runDirector,
    savePrevizSnapshot,
    setDirectorBrief,
    setWorldMatchStill,
    setWorldRefined,
    setWorldViewExcluded,
    setPrevizBlockingCamera,
    setPrevizHighFidelity,
    setPrevizObjectHidden,
    setPrevizUseInBursts,
    showAllPrevizObjects,
    syncShotList,
    toggleDirectorFrame,
    togglePropSheetIncluded,
    toggleVariantSelection,
    transformPrevizObject,
    undoPreviz,
    uploadCharacterVoice,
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

        <StudioCanvas />
      </CanvasActionsProvider>
    </StudioShellRoot>
  )
}
