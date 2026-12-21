"use client"

import {
  CanvasActionsProvider,
  type CanvasActionsContextValue,
} from "@/components/canvas/canvas-actions-context"
import { CanvasTopBar } from "@/components/canvas/canvas-top-bar"
import {
  pauseAllBurstVideos,
  playAllBurstVideos,
} from "@/components/canvas/media/canvas-video"
import { StudioCanvas } from "@/components/canvas/studio-canvas"
import { ThreadPersistenceBridge } from "@/hooks/use-casting-threads"
import { useCastingWorkflow } from "@/hooks/use-casting-workflow"
import { CharacterSheetsQueryBridge } from "@/hooks/use-character-sheets-queries"

import { DirectorChatSidebar } from "./director-chat/director-chat-sidebar"
import { PersistedPreferencesBridge } from "./persisted-preferences-bridge"
import { StudioGuideController } from "./studio-guide/studio-guide-controller"
import { StudioShellRoot } from "./studio-shell"
import { ThreadsSidebar } from "./threads-sidebar/threads-sidebar"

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

  const actionsContextValue: CanvasActionsContextValue = {
    ...workflow,
    pauseAllBursts: pauseAllBurstVideos,
    playAllBursts: playAllBurstVideos,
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
        <ThreadsSidebar
          onCreateThread={createNewThread}
          onDeleteThread={deleteThread}
          onRenameThread={renameThread}
          onSelectThread={selectThread}
        />
      }
    >
      <PersistedPreferencesBridge />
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
