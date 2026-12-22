"use client"

import { useAtomValue, useSetAtom } from "jotai"
import { memo, useEffect, useRef } from "react"

import { AgentProviderSwitch } from "@/components/canvas/top-bar/agent-provider-switch"
import { ImageModelSwitch } from "@/components/canvas/top-bar/image-model-switch"
import { MediaProviderSwitch } from "@/components/canvas/top-bar/media-provider-switch"
import { ProviderApiKeyControl } from "@/components/canvas/top-bar/provider-api-key-control"
import { MediaProviderLogo } from "@/components/canvas/top-bar/provider-logos"
import { VideoModelSwitch } from "@/components/canvas/top-bar/video-model-switch"
import {
  getDockStepViewAtom,
  getIsDockStepActiveAtom,
} from "@/components/canvas/use-pipeline-counts"
import { STUDIO_CHROME_MOTION } from "@/components/casting/studio-shell"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { SidebarTrigger } from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  activeThreadIdAtom,
  activeThreadTitleAtom,
  type CanvasStepId,
  directorChatOpenAtom,
  directorChatUnreadAtom,
  mediaProviderAtom,
  openStudioGuideAtom,
  studioGuideOpenAtom,
  toggleDirectorChatAtom,
} from "@/lib/atoms"
import { STEP_GROUP_SPECS, type StepGroupLayoutSpec } from "@/lib/canvas/layout"
import { STEP_HINTS } from "@/lib/canvas/step-hints"
import { AddIcon, DiscussIcon, HelpIcon, ResetIcon } from "@/lib/icons"
import { MEDIA_PROVIDERS } from "@/lib/pipeline/providers/provider-ids"
import { cn } from "@/lib/utils"

/** Props for {@link CanvasTopBar}. */
export interface CanvasTopBarProps {
  /** Callback to create a new empty casting thread. */
  onCreateThread: () => void
  /** Callback to smoothly pan & zoom the canvas to a step group. */
  onFocusStep: (stepId: CanvasStepId) => void
  /** Callback to reset the active thread. */
  onReset: () => void
}

const DockStepPill = memo(function DockStepPill({
  onFocusStep,
  spec,
}: {
  onFocusStep: (stepId: CanvasStepId) => void
  spec: StepGroupLayoutSpec
}) {
  const { badge, isBusy, isDimmed } = useAtomValue(
    getDockStepViewAtom(spec.stepId)
  )
  const isActive = useAtomValue(getIsDockStepActiveAtom(spec.stepId))
  const stepHint = STEP_HINTS[spec.stepId]
  const stepRef = useRef<HTMLButtonElement>(null)

  // Keep the focused step visible when shortcuts or side panels change the dock.
  useEffect(() => {
    const step = stepRef.current
    const nav = step?.closest("nav")
    if (!isActive || !step || !nav) return
    const observer = new ResizeObserver(() =>
      step.scrollIntoView({ block: "nearest", inline: "nearest" })
    )
    observer.observe(nav)
    observer.observe(step)
    return () => observer.disconnect()
  }, [isActive])

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-current={isActive ? "step" : undefined}
            className={cn(
              "relative px-2.5 tabular-nums",
              isActive
                ? "bg-hud-foreground text-hud"
                : isDimmed
                  ? "text-hud-foreground/55"
                  : "text-hud-foreground/90"
            )}
            onClick={() => onFocusStep(spec.stepId)}
            ref={stepRef}
            size="sm"
            variant={isActive ? "hud-active" : "hud"}
          />
        }
      >
        <span className={cn(isBusy && "text-shimmer")}>{spec.code}</span>
        <span
          className={cn(
            isActive ? "inline" : "sr-only @min-[1060px]:not-sr-only",
            isBusy && "text-shimmer"
          )}
        >
          {spec.title}
        </span>
        {badge && (
          <span className="text-xs tabular-nums opacity-70">{badge}</span>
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
              {spec.code} · {spec.title}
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
})

function ResetThreadControl({ onReset }: Pick<CanvasTopBarProps, "onReset">) {
  const threadId = useAtomValue(activeThreadIdAtom)
  const title = useAtomValue(activeThreadTitleAtom)

  return (
    <Popover key={threadId}>
      <PopoverTrigger
        render={
          <Button
            aria-label="Reset current thread"
            className="ml-1 hover:text-destructive"
            size="icon-sm"
            title="Reset current thread"
            variant="ghost"
          />
        }
      >
        <ResetIcon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent className="space-y-2">
        <PopoverTitle className="wrap-anywhere">Reset “{title}”?</PopoverTitle>
        <PopoverDescription>
          This stops active runs, clears the thread and deletes media used only
          by this thread. You can’t undo this.
        </PopoverDescription>
        <div className="flex justify-end gap-2 pt-1">
          <PopoverClose render={<Button size="sm" variant="secondary" />}>
            Cancel
          </PopoverClose>
          <PopoverClose
            onClick={onReset}
            render={<Button size="sm" variant="destructive" />}
          >
            Reset thread
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Thread and model tools above the canvas, pipeline and assistance below. */
export const CanvasTopBar = memo(function CanvasTopBar({
  onCreateThread,
  onFocusStep,
  onReset,
}: CanvasTopBarProps) {
  const activeThreadTitle = useAtomValue(activeThreadTitleAtom)
  const isChatOpen = useAtomValue(directorChatOpenAtom)
  const hasUnreadReply = useAtomValue(directorChatUnreadAtom)
  const toggleChat = useSetAtom(toggleDirectorChatAtom)
  const isGuideOpen = useAtomValue(studioGuideOpenAtom)
  const openStudioGuide = useSetAtom(openStudioGuideAtom)
  const provider = useAtomValue(mediaProviderAtom)
  const providerInfo = MEDIA_PROVIDERS[provider]

  return (
    <header
      className={cn(
        "@container pointer-events-none absolute inset-y-0 right-(--chrome-right) left-(--chrome-left) z-20",
        STUDIO_CHROME_MOTION
      )}
    >
      <div className="@container absolute inset-x-4 top-4 flex gap-2">
        <div
          role="group"
          aria-label="Thread controls"
          className="pointer-events-auto flex shrink-0 items-center gap-1 rounded-full bg-card p-1 text-xs"
        >
          <SidebarTrigger
            className="shrink-0"
            size="icon-sm"
            title="Toggle thread history (⌘B)"
            variant="ghost"
          />
          <span className="hidden px-1 font-medium @min-[1150px]:inline">
            Casting Director
          </span>
          <span
            className="hidden max-w-36 truncate px-1 text-muted-foreground @min-[520px]:inline"
            title={activeThreadTitle}
          >
            {activeThreadTitle}
          </span>
          <Button
            aria-label="New thread"
            onClick={onCreateThread}
            size="icon-sm"
            title="New thread"
            variant="secondary"
          >
            <AddIcon aria-hidden="true" />
          </Button>
          <ResetThreadControl onReset={onReset} />
        </div>

        <div
          aria-label="Studio models and providers"
          className="pointer-events-auto ml-auto no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-full bg-hud p-1"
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
        className="pointer-events-auto absolute bottom-4 left-4 hidden h-9 items-center gap-1.5 rounded-full px-1 text-xs text-frame-muted focus-ring transition-colors hover:text-frame-foreground @min-[840px]:inline-flex"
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
      <div className="@container absolute inset-x-4 bottom-4 flex justify-center gap-2 @min-[840px]:px-40">
        <nav
          aria-label="Canvas pipeline step groups"
          className="pointer-events-auto no-scrollbar flex min-w-0 scroll-px-1 items-center gap-0.5 overflow-x-auto rounded-full bg-hud p-1"
        >
          {STEP_GROUP_SPECS.map((spec) => (
            <DockStepPill
              key={spec.stepId}
              onFocusStep={onFocusStep}
              spec={spec}
            />
          ))}
        </nav>
        <div className="pointer-events-auto flex shrink-0 items-center gap-1 rounded-full bg-hud p-1">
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
