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
 * Main interactive studio workspace orchestrating all 9 step groups of the
 * Face Variation Casting Director, Burst Shooting Director, and Epic Director pipeline on a
 * full-bleed React Flow canvas, with IndexedDB multi-thread history in the sidebar.
 */
export function CastingStudioRoot() {
  const {
    activeThreadId,
    addExtraCharacters,
    addPropSheets,
    confirmCastAndProceedToScene,
    createNewThread,
    deleteThread,
    discussDirectorVideo,
    dismissProposal,
    draftShotList,
    focusStep,
    handleSceneStillUpload,
    handleSelfieUpload,
    isThreadsHydrated,
    reanalyzeSceneStill,
    refreshStoryIdeas,
    removeDirectorChatAttachment,
    removeExtraCharacter,
    removePropSheet,
    renameExtraCharacter,
    renamePropSheet,
    renameThread,
    renderProposal,
    replaceExtraCharacter,
    replacePropSheet,
    resetWorkflow,
    retryDirectorChatReply,
    retryBurstFrames,
    retryBurstVideo,
    retryCastingVariant,
    retryCharacterSheet,
    retryDirectorVideo,
    runBurstShooting,
    runCastingDirector,
    runDirectCast,
    runDirector,
    selectThread,
    sendDirectorChatMessage,
    stopDirectorChatReply,
    threads,
    toggleDirectorFrame,
    togglePropSheetIncluded,
    toggleVariantSelection,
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
    confirmCastAndProceedToScene,
    discussDirectorVideo,
    draftShotList,
    focusStep,
    handleSceneStillUpload,
    handleSelfieUpload,
    pauseAllBursts,
    playAllBursts,
    reanalyzeSceneStill,
    refreshStoryIdeas,
    removeExtraCharacter,
    removePropSheet,
    renameExtraCharacter,
    renamePropSheet,
    replaceExtraCharacter,
    replacePropSheet,
    retryBurstFrames,
    retryBurstVideo,
    retryCastingVariant,
    retryCharacterSheet,
    retryDirectorVideo,
    runBurstShooting,
    runCastingDirector,
    runDirectCast,
    runDirector,
    toggleDirectorFrame,
    togglePropSheetIncluded,
    toggleVariantSelection,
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
