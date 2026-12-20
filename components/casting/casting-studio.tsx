"use client"

import {
  CanvasActionsProvider,
  type CanvasActionsContextValue,
} from "@/components/canvas/canvas-actions-context"
import { CanvasTopBar } from "@/components/canvas/canvas-top-bar"
import { StudioCanvas } from "@/components/canvas/studio-canvas"
import { ThreadPersistenceBridge } from "@/hooks/use-casting-threads"
import { useCastingWorkflow } from "@/hooks/use-casting-workflow"
import { CharacterSheetsQueryBridge } from "@/hooks/use-character-sheets-queries"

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
 * Main interactive studio workspace orchestrating all 11 step groups of the
 * Face Variation Casting Director, Burst Shooting Director, and Epic Director pipeline on a
 * full-bleed React Flow canvas, with IndexedDB multi-thread history in the sidebar.
 */
export function CastingStudioRoot() {
  const workflow = useCastingWorkflow()
  const {
    createNewThread,
    deleteThread,
    dismissProposal,
    focusStep,
    removeDirectorChatAttachment,
    renameThread,
    renderProposal,
    resetWorkflow,
    retryDirectorChatReply,
    sendDirectorChatMessage,
    selectThread,
    stopDirectorChatReply,
  } = workflow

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
    ...workflow,
    pauseAllBursts,
    playAllBursts,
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
          onCreateThread={createNewThread}
          onDeleteThread={deleteThread}
          onRenameThread={renameThread}
          onSelectThread={selectThread}
        />
      }
    >
      <ThreadPersistenceBridge />
      <CharacterSheetsQueryBridge />

      <CanvasActionsProvider value={actionsContextValue}>
        <CanvasTopBar
          onCreateThread={createNewThread}
          onFocusStep={focusStep}
          onReset={resetWorkflow}
        />

        <StudioGuideController onFocusStep={focusStep} />

        <StudioCanvas />
      </CanvasActionsProvider>
    </StudioShellRoot>
  )
}
