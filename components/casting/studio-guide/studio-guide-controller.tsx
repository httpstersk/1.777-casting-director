"use client"

import { useAtom, useSetAtom } from "jotai"
import { memo, useState } from "react"

import { STUDIO_CHROME_MOTION } from "@/components/casting/studio-shell"
import { Button } from "@/components/ui/button"
import { useMountEffect } from "@/hooks/use-mount-effect"
import { useWindowKeydown } from "@/hooks/use-window-keydown"
import {
  type CanvasStepId,
  openStudioGuideAtom,
  studioGuideOpenAtom,
} from "@/lib/atoms"
import { CloseIcon, GuideIcon } from "@/lib/icons"
import {
  classifyStudioVisit,
  readStudioGuideRecord,
  writeStudioGuideRecord,
} from "@/lib/studio-guide"
import { cn, isGlobalShortcutEvent } from "@/lib/utils"

import { StudioGuideDialog } from "./studio-guide-dialog"

/** Props for {@link StudioGuideController}. */
export interface StudioGuideControllerProps {
  /** True when IndexedDB already holds user work across saved threads. */
  hasExistingWork: boolean
  /** True once IndexedDB hydration has finished so first-time vs. returning detection is accurate. */
  isHydrated: boolean
  /** Smoothly pans & zooms the canvas to a step group. */
  onFocusStep: (stepId: CanvasStepId) => void
}

/**
 * Mounted once IndexedDB hydration finishes so visit classification runs
 * exactly once per page load without a guarded `useEffect`.
 */
function StudioGuideVisitCheck({
  hasExistingWork,
  onFirstTime,
  onReturningAfterBreak,
}: {
  hasExistingWork: boolean
  onFirstTime: () => void
  onReturningAfterBreak: () => void
}) {
  useMountEffect(() => {
    const now = Date.now()
    const record = readStudioGuideRecord()
    const visit = classifyStudioVisit({ hasExistingWork, now, record })

    if (visit === "first-time") {
      onFirstTime()
      writeStudioGuideRecord({
        dismissedWelcome: false,
        lastSeenAt: now,
      })
      return
    }

    if (visit === "returning-after-break") {
      onReturningAfterBreak()
    }

    writeStudioGuideRecord({
      dismissedWelcome: true,
      lastSeenAt: now,
    })
  })

  return null
}

/**
 * Orchestrates the Studio Guide modal, the `?` shortcut, first-time onboarding,
 * and the non-blocking "Welcome back" refresher pill for users returning after
 * a long break.
 */
export const StudioGuideController = memo(function StudioGuideController({
  hasExistingWork,
  isHydrated,
  onFocusStep,
}: StudioGuideControllerProps) {
  const [isGuideOpen, setIsGuideOpen] = useAtom(studioGuideOpenAtom)
  const openStudioGuide = useSetAtom(openStudioGuideAtom)
  const [showWelcomeBackPill, setShowWelcomeBackPill] = useState(false)

  useWindowKeydown((event) => {
    if (!isGlobalShortcutEvent(event)) return
    if (event.key !== "?") return
    event.preventDefault()
    if (isGuideOpen) {
      setIsGuideOpen(false)
      writeStudioGuideRecord({
        dismissedWelcome: true,
        lastSeenAt: Date.now(),
      })
    } else {
      setShowWelcomeBackPill(false)
      openStudioGuide("manual")
    }
  })

  function handleOpenRefresher() {
    setShowWelcomeBackPill(false)
    openStudioGuide("returning")
  }

  return (
    <>
      {isHydrated && (
        <StudioGuideVisitCheck
          hasExistingWork={hasExistingWork}
          onFirstTime={() => openStudioGuide("first-time")}
          onReturningAfterBreak={() => setShowWelcomeBackPill(true)}
        />
      )}

      {showWelcomeBackPill && !isGuideOpen && (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 top-4 z-30 flex justify-center px-4 md:pr-[calc(var(--chrome-right,0px)+1rem)] md:pl-[calc(var(--chrome-left,0px)+1rem)]",
            STUDIO_CHROME_MOTION
          )}
          role="status"
        >
          <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-hud p-1 pl-3 text-xs text-hud-foreground">
            <span className="pr-1">Welcome back · Need a quick refresher?</span>
            <Button
              onClick={handleOpenRefresher}
              size="sm"
              type="button"
              variant="hud-active"
            >
              <GuideIcon aria-hidden="true" />
              <span>Quick guide</span>
            </Button>
            <Button
              aria-label="Dismiss welcome back notice"
              onClick={() => setShowWelcomeBackPill(false)}
              size="icon-sm"
              type="button"
              variant="hud"
            >
              <CloseIcon aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      <StudioGuideDialog onFocusStep={onFocusStep} />
    </>
  )
})
