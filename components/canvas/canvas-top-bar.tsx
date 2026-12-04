"use client"

import { useQuery } from "@tanstack/react-query"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { memo } from "react"

import { usePipelineCounts } from "@/components/canvas/use-pipeline-counts"
import { Button } from "@/components/ui/button"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { STUDIO_CHROME_MOTION } from "@/components/casting/studio-shell"
import { SidebarTrigger } from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  agentProviderQueryOptions,
  type AgentProviderStatus,
} from "@/lib/api/casting-api"
import {
  agentProviderAtom,
  type CanvasStepId,
  canvasFocusRequestAtom,
  directorChatOpenAtom,
  directorChatUnreadAtom,
  imageModelAtom,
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
import {
  AGENT_PROVIDER_OPTIONS,
  type AgentProviderId,
  DEFAULT_AGENT_PROVIDER,
  IMAGE_MODEL_OPTIONS,
} from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

function formatAgentProviderTooltip(
  id: AgentProviderId,
  fallback: string,
  status?: AgentProviderStatus
): string {
  if (!status) return fallback
  if (id === "openai") {
    return status.openai.available
      ? `OpenAI API (${status.openai.model})`
      : "OpenAI API (OPENAI_API_KEY not configured)"
  }

  if (status.codex.available) {
    const model = status.codex.configuredModel ?? status.codex.defaultModel
    const details = [status.codex.planType, model].filter(Boolean).join(" · ")
    return details
      ? `Local Codex App Server (${details})`
      : "Local Codex App Server (ready)"
  }

  return status.codex.reason
    ? `Local Codex unavailable: ${status.codex.reason}`
    : "Local Codex unavailable"
}

const AgentProviderSwitch = memo(function AgentProviderSwitch() {
  const [storedProvider, setStoredProvider] = useAtom(agentProviderAtom)
  const { data: status } = useQuery(agentProviderQueryOptions())

  const activeProvider: AgentProviderId =
    storedProvider ?? status?.defaultProvider ?? DEFAULT_AGENT_PROVIDER

  const activeUnavailable =
    status !== undefined &&
    (activeProvider === "codex"
      ? !status.codex.available
      : !status.openai.available)

  const unavailableMessage =
    activeProvider === "codex"
      ? (status?.codex.reason ?? "Local Codex unavailable")
      : "OPENAI_API_KEY is not configured"

  return (
    <div className="relative">
      <SegmentedControl
        aria-label="Studio agent provider"
        onValueChange={setStoredProvider}
        options={AGENT_PROVIDER_OPTIONS.map((option) => ({
          label: option.label,
          title: formatAgentProviderTooltip(
            option.id,
            option.longLabel,
            status
          ),
          value: option.id,
        }))}
        value={activeProvider}
      />
      {activeUnavailable && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 right-1.5 size-1.5 rounded-full bg-destructive"
            title={unavailableMessage}
          />
          <span className="sr-only">({unavailableMessage})</span>
        </>
      )}
    </div>
  )
})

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
  const [imageModel, setImageModel] = useAtom(imageModelAtom)

  return (
    <header className="pointer-events-none absolute inset-0 z-20">
      {/* Top-left: wordmark + active thread title, directly on the frame */}
      <div
        className={cn(
          "absolute top-4 left-[calc(var(--chrome-left,0px)+1rem)] hidden h-9 max-w-[60vw] items-center gap-2 text-xs sm:flex",
          STUDIO_CHROME_MOTION
        )}
      >
        <span className="shrink-0 font-medium text-frame-foreground">
          Casting Director
        </span>
        <span className="truncate text-frame-muted">{activeThreadTitle}</span>
      </div>

      {/* Top-right: global studio agent provider + image model switches */}
      <div
        className={cn(
          "pointer-events-auto absolute top-4 right-[calc(var(--chrome-right,0px)+1rem)] flex items-center gap-2",
          STUDIO_CHROME_MOTION
        )}
      >
        <AgentProviderSwitch />
        <SegmentedControl
          aria-label="AI image model"
          onValueChange={setImageModel}
          options={IMAGE_MODEL_OPTIONS.map((option) => ({
            label: option.label,
            title: `${option.longLabel} (fal: ${option.endpointId})`,
            value: option.id,
          }))}
          value={imageModel}
        />
      </div>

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
                      className="max-w-xs rounded-field bg-hud px-3 py-2 text-hud-foreground"
                      side="top"
                      sideOffset={10}
                    >
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">
                            {spec.code}—{spec.title}
                          </span>
                          <kbd className="rounded-inset bg-hud-active px-1.5 py-0.5 font-mono text-xs text-hud-foreground/80">
                            {stepHint.shortcut}
                          </kbd>
                        </div>
                        <span className="text-hud-foreground/70">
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
