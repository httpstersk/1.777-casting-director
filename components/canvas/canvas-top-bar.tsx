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

function OpenAILogo() {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5 shrink-0"
      fill="currentColor"
      fillRule="evenodd"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z" />
    </svg>
  )
}

function CodexLogo() {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5 shrink-0"
      fill="currentColor"
      fillRule="evenodd"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        clipRule="evenodd"
        d="M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z"
      />
    </svg>
  )
}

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
          icon: option.id === "openai" ? <OpenAILogo /> : <CodexLogo />,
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
