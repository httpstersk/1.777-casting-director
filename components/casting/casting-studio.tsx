"use client"

import { useAtom } from "jotai"
import { useCallback, useMemo } from "react"

import {
  CanvasActionsProvider,
  type CanvasActionsContextValue,
} from "@/components/canvas/canvas-actions-context"
import { CanvasTopBar } from "@/components/canvas/canvas-top-bar"
import { StudioCanvas } from "@/components/canvas/studio-canvas"
import { useCastingWorkflow } from "@/hooks/use-casting-workflow"
import { inspectedMediaAtom } from "@/lib/atoms"
import { DEFAULT_THREAD_TITLE } from "@/lib/storage"

import { MediaLightboxRoot } from "./media-lightbox"
import { StudioShellRoot } from "./studio-shell"
import { StudioThreadsSidebar } from "./studio-threads-sidebar"

/**
 * Main interactive studio workspace orchestrating all 6 step groups of the
 * Face Variation Casting Director and Burst Shooting Director pipeline on a
 * full-bleed React Flow canvas, with IndexedDB multi-thread history in the sidebar.
 */
export function CastingStudioRoot() {
  const {
    activeThreadId,
    addPropSheets,
    confirmCastAndProceedToScene,
    createNewThread,
    deleteThread,
    focusStep,
    handleSceneStillUpload,
    handleSelfieUpload,
    isThreadsHydrated,
    openLightbox,
    removePropSheet,
    renamePropSheet,
    renameThread,
    replacePropSheet,
    resetWorkflow,
    retryBurstFrames,
    retryBurstVideo,
    retryCastingVariant,
    retryCharacterSheet,
    runBurstShooting,
    runCastingDirector,
    runDirectCast,
    selectThread,
    threads,
    togglePropSheetIncluded,
    toggleVariantSelection,
  } = useCastingWorkflow()

  const [inspectedMedia, setInspectedMedia] = useAtom(inspectedMediaAtom)

  const activeThreadTitle = useMemo(() => {
    const active = threads.find((thread) => thread.id === activeThreadId)
    return active?.title ?? DEFAULT_THREAD_TITLE
  }, [activeThreadId, threads])

  const playAllBursts = useCallback(() => {
    const videos = document.querySelectorAll<HTMLVideoElement>(
      'video[data-burst-monitor="true"]'
    )
    videos.forEach((video) => {
      video.currentTime = 0
      void video.play().catch(() => undefined)
    })
  }, [])

  const pauseAllBursts = useCallback(() => {
    const videos = document.querySelectorAll<HTMLVideoElement>(
      'video[data-burst-monitor="true"]'
    )
    videos.forEach((video) => {
      video.pause()
    })
  }, [])

  const actionsContextValue = useMemo<CanvasActionsContextValue>(
    () => ({
      addPropSheets,
      confirmCastAndProceedToScene,
      focusStep,
      handleSceneStillUpload,
      handleSelfieUpload,
      openLightbox,
      pauseAllBursts,
      playAllBursts,
      removePropSheet,
      renamePropSheet,
      replacePropSheet,
      retryBurstFrames,
      retryBurstVideo,
      retryCastingVariant,
      retryCharacterSheet,
      runBurstShooting,
      runCastingDirector,
      runDirectCast,
      togglePropSheetIncluded,
      toggleVariantSelection,
    }),
    [
      addPropSheets,
      confirmCastAndProceedToScene,
      focusStep,
      handleSceneStillUpload,
      handleSelfieUpload,
      openLightbox,
      pauseAllBursts,
      playAllBursts,
      removePropSheet,
      renamePropSheet,
      replacePropSheet,
      retryBurstFrames,
      retryBurstVideo,
      retryCastingVariant,
      retryCharacterSheet,
      runBurstShooting,
      runCastingDirector,
      runDirectCast,
      togglePropSheetIncluded,
      toggleVariantSelection,
    ]
  )

  return (
    <StudioShellRoot
      sidebar={
        <StudioThreadsSidebar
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

      <MediaLightboxRoot
        media={inspectedMedia}
        onClose={() => setInspectedMedia(null)}
      />
    </StudioShellRoot>
  )
}
