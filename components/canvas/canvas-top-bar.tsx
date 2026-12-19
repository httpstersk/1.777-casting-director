"use client"

import { useAtomValue, useSetAtom } from "jotai"
import { memo } from "react"

import { AgentProviderSwitch } from "@/components/canvas/top-bar/agent-provider-switch"
import { ImageModelSwitch } from "@/components/canvas/top-bar/image-model-switch"
import { MediaProviderSwitch } from "@/components/canvas/top-bar/media-provider-switch"
import { ProviderApiKeyControl } from "@/components/canvas/top-bar/provider-api-key-control"
import { MediaProviderLogo } from "@/components/canvas/top-bar/provider-logos"
import { VideoModelSwitch } from "@/components/canvas/top-bar/video-model-switch"
import { usePipelineCounts } from "@/components/canvas/use-pipeline-counts"
import { Button } from "@/components/ui/button"
import { STUDIO_CHROME_MOTION } from "@/components/casting/studio-shell"
import { SidebarTrigger } from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  type CanvasStepId,
  canvasFocusRequestAtom,
  directorChatOpenAtom,
  directorChatUnreadAtom,
  mediaProviderAtom,
  openStudioGuideAtom,
  studioGuideOpenAtom,
  toggleDirectorChatAtom,
} from "@/lib/atoms"
import { STEP_GROUP_SPECS } from "@/lib/canvas/layout"
import { STEP_HINTS } from "@/lib/canvas/step-hints"
import {
  resolveActiveStepId,
  resolveStepBadge,
  resolveStepBusy,
  resolveStepDimmed,
} from "@/lib/canvas/step-status"
import { AddIcon, DiscussIcon, HelpIcon, ResetIcon } from "@/lib/icons"
import { MEDIA_PROVIDERS } from "@/lib/pipeline/providers/provider-ids"
import { cn } from "@/lib/utils"

/** Props for {@link CanvasTopBar}. */
export interface CanvasTopBarProps {
  /** Active thread title shown in the top-left label. */
  activeThreadTitle: string
  /** Callback to create a new empty casting thread. */
  onCreateThread: () => void
  /** Callback to smoothly pan & zoom the canvas to a step group. */
  onFocusStep: (stepId: CanvasStepId) => void
  /** Callback to reset the active thread. */
  onReset: () => void
}

/**
 * Floating studio chrome over the React Flow canvas, in two pieces:
 *
 * - A quiet wordmark + thread title drawn directly on the frame, top-left.
 * - One dark pill dock at the bottom center: sidebar toggle, the 10 step
 *   navigation pills (1–9 and 0 hotkeys), and the reset / new-thread actions.
 *
 * The active step is a filled pill; locked steps stay dimmed. A busy step
 * shimmers its label text. Step
 * titles hide below the `xl` breakpoint so the dock stays one row.
 */
export const CanvasTopBar = memo(function CanvasTopBar({
  activeThreadTitle,
  onCreateThread,
  onFocusStep,
  onReset,
}: CanvasTopBarProps) {
  const counts = usePipelineCounts()
  const focusRequest = useAtomValue(canvasFocusRequestAtom)
  const activeStepId = resolveActiveStepId(counts, focusRequest?.stepId)
  const isChatOpen = useAtomValue(directorChatOpenAtom)
  const hasUnreadReply = useAtomValue(directorChatUnreadAtom)
  const toggleChat = useSetAtom(toggleDirectorChatAtom)
  const isGuideOpen = useAtomValue(studioGuideOpenAtom)
  const openStudioGuide = useSetAtom(openStudioGuideAtom)
  const provider = useAtomValue(mediaProviderAtom)
  const providerInfo = MEDIA_PROVIDERS[provider]

  return (
    <header className="pointer-events-none absolute inset-0 z-20">
      {/* Top band: wordmark + thread title on the left, unified 36px engine HUD bar on the right */}
      <div
        className={cn(
          "@container absolute inset-x-0 top-4 flex h-9 items-center justify-between gap-3 pr-[calc(var(--chrome-right,0px)+1rem)] pl-[calc(var(--chrome-left,0px)+1rem)]",
          STUDIO_CHROME_MOTION
        )}
      >
        <div className="hidden min-w-0 items-center gap-2 text-xs sm:flex">
          <span className="shrink-0 font-medium text-frame-foreground">
            Casting Director
          </span>
          <span className="truncate text-frame-muted">{activeThreadTitle}</span>
        </div>

        <div
          aria-label="Studio models and providers"
          className="no-scrollbar pointer-events-auto ml-auto flex max-w-full shrink-0 items-center gap-0.5 overflow-x-auto rounded-full bg-hud p-1"
          role="toolbar"
        >
          <AgentProviderSwitch />
          <span aria-hidden="true" className="hud-divider" />
          <MediaProviderSwitch />
          <ImageModelSwitch />
          <VideoModelSwitch />
          <span aria-hidden="true" className="hud-divider" />
          <ProviderApiKeyControl />
        </div>
      </div>

      {/* Bottom-left: quiet provider attribution balancing the bottom-right zoom pill */}
      <a
        aria-label={`Powered by ${providerInfo.label}`}
        className={cn(
          "focus-ring pointer-events-auto absolute bottom-4 left-[calc(var(--chrome-left,0px)+1rem)] hidden h-9 items-center gap-1.5 rounded-full px-1 text-xs text-frame-muted transition-colors hover:text-frame-foreground md:inline-flex",
          STUDIO_CHROME_MOTION
        )}
        href={providerInfo.homeUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        <span>Powered by</span>
        <MediaProviderLogo provider={provider} />
        <span className="font-medium text-frame-foreground/85">
          {providerInfo.label}
        </span>
      </a>

      {/* Bottom center: the dock */}
      <div
        className={cn(
          "@container absolute inset-x-0 bottom-4 flex justify-center px-4 md:pr-[calc(var(--chrome-right,0px)+9.5rem)] md:pl-[calc(var(--chrome-left,0px)+9.5rem)]",
          STUDIO_CHROME_MOTION
        )}
      >
        <div className="pointer-events-auto no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-hud p-1">
          <SidebarTrigger
            className="shrink-0"
            size="icon-sm"
            title="Toggle thread history (⌘B)"
            variant="hud-active"
          />

          <span aria-hidden="true" className="hud-divider" />

          <TooltipProvider delay={280}>
            <nav
              aria-label="Canvas pipeline step groups"
              className="flex items-center gap-0.5"
            >
              {STEP_GROUP_SPECS.map((spec) => {
                const badge = resolveStepBadge(spec.stepId, counts)
                const isBusy = resolveStepBusy(spec.stepId, counts)
                const isDimmed = resolveStepDimmed(spec.stepId, counts)
                const isActive = activeStepId === spec.stepId
                const stepHint = STEP_HINTS[spec.stepId]

                return (
                  <Tooltip key={spec.stepId}>
                    <TooltipTrigger
                      render={
                        <Button
                          aria-current={isActive ? "step" : undefined}
                          className={cn(
                            "relative px-2.5",
                            isDimmed && "opacity-45"
                          )}
                          onClick={() => onFocusStep(spec.stepId)}
                          size="sm"
                          variant={isActive ? "hud-active" : "hud"}
                        />
                      }
                    >
                      <span
                        className={cn(
                          !isActive && "opacity-60",
                          isBusy && "text-shimmer"
                        )}
                      >
                        {spec.code}
                      </span>
                      <span
                        className={cn(
                          isActive ? "inline" : "hidden @min-[1100px]:inline",
                          isBusy && "text-shimmer"
                        )}
                      >
                        {spec.title}
                      </span>
                      {badge && (
                        <span className="text-xs tabular-nums opacity-70">
                          {badge}
                        </span>
                      )}
                      {isBusy && <span className="sr-only">(running)</span>}
                    </TooltipTrigger>
                    <TooltipContent
                      className="max-w-xs rounded-md border border-hud-foreground/10 bg-hud px-3 py-2.5 text-hud-foreground shadow-lg"
                      side="top"
                      sideOffset={10}
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-medium tracking-tight">
                            {spec.code}—{spec.title}
                          </span>
                          <kbd className="rounded-sm bg-hud-active px-1.5 py-0.5 font-mono text-[11px] leading-none text-hud-foreground/80">
                            {stepHint.shortcut}
                          </kbd>
                        </div>
                        <span className="leading-snug text-hud-foreground/70">
                          {stepHint.canvasCaption}
                        </span>
                      </div>
                    </TooltipContent>
                  </Tooltip>
                )
              })}
            </nav>
          </TooltipProvider>

          <span aria-hidden="true" className="hud-divider" />

          <Button
            aria-label="Reset current thread"
            className="hover:text-destructive"
            onClick={onReset}
            size="icon-sm"
            title="Reset current thread"
            variant="hud"
          >
            <ResetIcon aria-hidden="true" />
          </Button>

          <Button
            aria-label="New thread"
            onClick={onCreateThread}
            size="icon-sm"
            title="New thread"
            variant="hud"
          >
            <AddIcon aria-hidden="true" />
          </Button>

          <span aria-hidden="true" className="hud-divider" />

          <Button
            aria-label="Director chat"
            aria-pressed={isChatOpen}
            className="relative"
            onClick={() => toggleChat()}
            size="icon-sm"
            title="Director chat (⌘J)"
            variant={isChatOpen ? "hud-active" : "hud"}
          >
            <DiscussIcon aria-hidden="true" />
            {hasUnreadReply && (
              <>
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-signal"
                />
                <span className="sr-only">(new reply)</span>
              </>
            )}
          </Button>

          <Button
            aria-label="Studio guide"
            aria-pressed={isGuideOpen}
            onClick={() => openStudioGuide("manual")}
            size="icon-sm"
            title="Studio guide (?)"
            variant={isGuideOpen ? "hud-active" : "hud"}
          >
            <HelpIcon aria-hidden="true" />
          </Button>
        </div>
      </div>
    </header>
  )
})
