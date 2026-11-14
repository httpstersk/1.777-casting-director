"use client"

import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { memo } from "react"

import {
  type PipelineCounts,
  usePipelineCounts,
} from "@/components/canvas/use-pipeline-counts"
import { resolveStepGroupStatus } from "@/components/canvas/nodes/step-group-node"
import { Button } from "@/components/ui/button"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { SidebarTrigger } from "@/components/ui/sidebar"
import {
  type CanvasStepId,
  canvasFocusRequestAtom,
  directorChatOpenAtom,
  directorChatUnreadAtom,
  imageModelAtom,
  toggleDirectorChatAtom,
} from "@/lib/atoms"
import { STEP_GROUP_SPECS } from "@/lib/canvas/layout"
import { AddIcon, DiscussIcon, ResetIcon } from "@/lib/icons"
import {
  BURST_VIDEO_COUNT,
  DIRECTOR_VIDEO_COUNT,
  IMAGE_MODEL_OPTIONS,
} from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

/** Progress badge and busy/completed state for one dock step pill. */
interface TopBarStepStatus {
  /** Compact numeric badge (e.g. `"4/10"`), or `undefined` when nothing to show. */
  badge?: string
  isBusy: boolean
  isCompleted: boolean
}

/** Resolves a dock step pill's badge and busy/completed state from the shared pipeline counts. */
function resolveTopBarStepStatus(
  stepId: CanvasStepId,
  counts: PipelineCounts
): TopBarStepStatus {
  switch (stepId) {
    case "reference":
      return { isBusy: false, isCompleted: Boolean(counts.selfieImage) }
    case "casting":
      return {
        badge:
          counts.castingIsBusy && counts.readyVariantsCount > 0
            ? `${counts.readyVariantsCount}/10`
            : undefined,
        isBusy: counts.castingIsBusy,
        isCompleted:
          !counts.isDirectCast &&
          counts.readyVariantsCount > 0 &&
          !counts.castingIsBusy,
      }
    case "sheets":
      return {
        badge:
          counts.selectedCount > 0
            ? counts.sheetsIsBusy
              ? `${counts.readySheetsCount}/${counts.selectedCount}`
              : `${counts.selectedCount}`
            : undefined,
        isBusy: counts.sheetsIsBusy,
        isCompleted:
          counts.selectedCount > 0 &&
          counts.readySheetsCount === counts.selectedCount,
      }
    case "scene":
      return {
        isBusy: false,
        isCompleted: Boolean(
          counts.sceneStillImage && counts.selectedCount > 0
        ),
      }
    case "props":
      return {
        badge:
          counts.propCounts.included > 0
            ? `${counts.propCounts.included}`
            : undefined,
        isBusy: false,
        isCompleted: counts.propCounts.included > 0,
      }
    case "previz":
      return {
        badge:
          counts.previzIsBusy && counts.previzHighFidelity
            ? `${counts.previzMeshes.ready}/${counts.previzMeshes.total}`
            : undefined,
        isBusy: counts.previzIsBusy,
        isCompleted: counts.previzState?.status === "done",
      }
    case "world":
      return {
        badge:
          counts.worldState?.status === "review"
            ? `${counts.worldKeptViews}`
            : undefined,
        isBusy: counts.worldIsBusy,
        isCompleted: counts.worldState?.status === "done",
      }
    case "selects":
      return {
        badge:
          counts.selectedFramesCount > 0
            ? `${counts.selectedFramesCount}`
            : undefined,
        isBusy: counts.selectsIsBusy,
        isCompleted: counts.selectedFramesCount > 0 && !counts.selectsIsBusy,
      }
    case "bursts":
      return {
        badge:
          counts.burstsIsBusy && counts.readyBurstsCount > 0
            ? `${counts.readyBurstsCount}/${BURST_VIDEO_COUNT}`
            : undefined,
        isBusy: counts.burstsIsBusy,
        isCompleted: counts.readyBurstsCount > 0 && !counts.burstsIsBusy,
      }
    case "shotList":
      if (counts.isStoryboardDisabled)
        return { isBusy: false, isCompleted: false }
      return {
        badge: counts.shotCount > 0 ? `${counts.shotCount}` : undefined,
        isBusy: counts.shotListIsBusy,
        isCompleted: counts.shotCount > 0 && !counts.shotListIsBusy,
      }
    case "director":
      return {
        badge: counts.directorIsBusy
          ? `${counts.readyDirectorVideosCount}/${DIRECTOR_VIDEO_COUNT}`
          : counts.readyDirectorVideosCount > 0
            ? `${counts.readyDirectorVideosCount}`
            : counts.directorFramesCount > 0
              ? `${counts.directorFramesCount}`
              : undefined,
        isBusy: counts.directorIsBusy,
        isCompleted:
          counts.readyDirectorVideosCount > 0 && !counts.directorIsBusy,
      }
  }
}

/** Picks whichever step group the canvas should treat as "active" right now. */
function resolveActiveStepId(
  counts: PipelineCounts,
  focusedStepId: CanvasStepId | undefined
): CanvasStepId {
  if (focusedStepId) return focusedStepId
  if (counts.directorRun) return "director"
  if (counts.shotCount > 0 && !counts.isStoryboardDisabled) return "shotList"
  if (counts.burstRun) return "bursts"
  if (counts.worldState) return "world"
  if (counts.previzState) return "previz"
  if (counts.sceneStillImage) return "scene"
  if (counts.selectedCount > 0) return "sheets"
  if (counts.castingRun) return "casting"
  return "reference"
}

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
  const [imageModel, setImageModel] = useAtom(imageModelAtom)

  return (
    <header className="pointer-events-none absolute inset-0 z-20">
      {/* Top-left: wordmark + active thread title, directly on the frame */}
      <div className="absolute top-4 left-4 flex max-w-[60vw] items-baseline gap-2 text-xs">
        <span className="shrink-0 font-medium text-frame-foreground">
          Casting Director
        </span>
        <span className="truncate text-frame-muted">{activeThreadTitle}</span>
      </div>

      {/* Top-right: global image model switch (portraits + character sheets) */}
      <div className="pointer-events-auto absolute top-4 right-4">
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
      <div className="absolute inset-x-0 bottom-4 flex justify-center px-4">
        <div className="pointer-events-auto no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-hud p-1">
          <SidebarTrigger
            className="shrink-0"
            size="icon"
            title="Toggle thread history (⌘B)"
            variant="hud-active"
          />

          <span
            aria-hidden="true"
            className="mx-0.5 h-4 w-px shrink-0 bg-white/12"
          />

          <nav
            aria-label="Canvas pipeline step groups"
            className="flex items-center gap-0.5"
          >
            {STEP_GROUP_SPECS.map((spec) => {
              const { badge, isBusy } = resolveTopBarStepStatus(
                spec.stepId,
                counts
              )
              const { isDimmed } = resolveStepGroupStatus(spec.stepId, counts)
              const isActive = activeStepId === spec.stepId

              return (
                <Button
                  aria-current={isActive ? "step" : undefined}
                  className={cn("relative px-2.5", isDimmed && "opacity-45")}
                  key={spec.stepId}
                  onClick={() => onFocusStep(spec.stepId)}
                  size="sm"
                  title={
                    Number.isNaN(Number(spec.code))
                      ? spec.title
                      : `${spec.title} (Shortcut: ${Number(spec.code)})`
                  }
                  variant={isActive ? "hud-active" : "hud"}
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
                      isActive ? "inline" : "hidden xl:inline",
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
                </Button>
              )
            })}
          </nav>

          <span
            aria-hidden="true"
            className="mx-0.5 h-4 w-px shrink-0 bg-white/12"
          />

          <Button
            aria-label="Reset current thread"
            className="hover:text-destructive"
            onClick={onReset}
            size="icon"
            title="Reset current thread"
            variant="hud"
          >
            <ResetIcon aria-hidden="true" />
          </Button>

          <Button
            aria-label="New thread"
            onClick={onCreateThread}
            size="icon"
            title="New thread"
            variant="hud"
          >
            <AddIcon aria-hidden="true" />
          </Button>

          <span
            aria-hidden="true"
            className="mx-0.5 h-4 w-px shrink-0 bg-white/12"
          />

          <Button
            aria-label="Director chat"
            aria-pressed={isChatOpen}
            className="relative"
            onClick={() => toggleChat()}
            size="icon"
            title="Director chat (⌘J)"
            variant={isChatOpen ? "hud-active" : "hud"}
          >
            <DiscussIcon aria-hidden="true" />
            {hasUnreadReply && (
              <>
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 size-1.5 rounded-full bg-signal"
                />
                <span className="sr-only">(new reply)</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </header>
  )
})
