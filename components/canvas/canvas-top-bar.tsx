"use client"

import { useAtomValue } from "jotai"
import { memo } from "react"

import {
  type PipelineCounts,
  usePipelineCounts,
} from "@/components/canvas/use-pipeline-counts"
import { resolveStepGroupStatus } from "@/components/canvas/nodes/step-group-node"
import { Button } from "@/components/ui/button"
import { LiveDot } from "@/components/ui/live-dot"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { type CanvasStepId, canvasFocusRequestAtom } from "@/lib/atoms"
import { STEP_GROUP_SPECS } from "@/lib/canvas/layout"
import { AddIcon, ResetIcon } from "@/lib/icons"
import { DIRECTOR_VIDEO_COUNT } from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

/** Progress badge and busy/completed state for one top-bar step pill. */
interface TopBarStepStatus {
  /** Compact numeric badge (e.g. `"4/10"`), or `undefined` when nothing to show. */
  badge?: string
  isBusy: boolean
  isCompleted: boolean
}

/** Resolves a top-bar step pill's badge and busy/completed state from the shared pipeline counts. */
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
            ? `${counts.readyBurstsCount}/6`
            : undefined,
        isBusy: counts.burstsIsBusy,
        isCompleted: counts.readyBurstsCount > 0 && !counts.burstsIsBusy,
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
  if (counts.burstRun) return "bursts"
  if (counts.sceneStillImage) return "scene"
  if (counts.selectedCount > 0) return "sheets"
  if (counts.castingRun) return "casting"
  return "reference"
}

/** Props for {@link CanvasTopBar}. */
export interface CanvasTopBarProps {
  /** Active thread title shown in the left cluster. */
  activeThreadTitle: string
  /** Callback to create a new empty casting thread. */
  onCreateThread: () => void
  /** Callback to smoothly pan & zoom the canvas to a step group. */
  onFocusStep: (stepId: CanvasStepId) => void
  /** Callback to reset the active thread. */
  onReset: () => void
}

/**
 * Floating single-row studio HUD bar over the React Flow canvas.
 * Provides sidebar toggle, active thread title, 8 step navigation pills,
 * and quick thread actions. Each pill prefixes the step name with its number
 * and an em dash. The active step is a solid signal-red pill; unlocked steps
 * tint their number red and locked ones leave it muted.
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

  return (
    <header className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2">
      {/* Left Cluster: Sidebar Trigger + Thread Title */}
      <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-card p-1">
        <SidebarTrigger />
        <span className="max-w-[180px] truncate pr-3 pl-1 text-xs font-medium text-foreground sm:max-w-[240px]">
          {activeThreadTitle}
        </span>
      </div>

      {/* Center Cluster: 8 Step Navigation Pills (1-8 hotkeys) */}
      <nav
        aria-label="Canvas pipeline step groups"
        className="pointer-events-auto flex items-center gap-0.5 rounded-full bg-card p-1"
      >
        {STEP_GROUP_SPECS.map((spec) => {
          const { badge, isBusy } = resolveTopBarStepStatus(spec.stepId, counts)
          const { isDimmed, isUnlocked } = resolveStepGroupStatus(
            spec.stepId,
            counts
          )
          const isActive = activeStepId === spec.stepId

          return (
            <Button
              aria-current={isActive ? "step" : undefined}
              className="px-2.5"
              key={spec.stepId}
              onClick={() => onFocusStep(spec.stepId)}
              size="sm"
              title={`${spec.title} (Shortcut: ${Number(spec.code)})`}
              variant={isActive ? "signal" : "ghost"}
            >
              <span>
                <span
                  className={cn(
                    !isActive &&
                      (isUnlocked && !isDimmed
                        ? "text-signal"
                        : "text-muted-foreground")
                  )}
                >
                  {spec.code}—
                </span>
                {spec.title}
              </span>
              {badge && (
                <span
                  className={cn(
                    "text-xs tabular-nums",
                    isActive
                      ? "text-signal-foreground/90"
                      : "text-muted-foreground"
                  )}
                >
                  {badge}
                </span>
              )}
              {isBusy && (
                <LiveDot
                  className={isActive ? "bg-signal-foreground" : undefined}
                  size="sm"
                />
              )}
            </Button>
          )
        })}
      </nav>

      {/* Right Cluster: thread actions */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        <Button
          aria-label="Reset current thread"
          className="hover:text-destructive"
          onClick={onReset}
          size="icon-lg"
          title="Reset current thread"
          variant="raised"
        >
          <ResetIcon aria-hidden="true" />
        </Button>

        <Button
          aria-label="New thread"
          className="hover:bg-signal hover:text-signal-foreground"
          onClick={onCreateThread}
          size="icon-lg"
          title="New thread"
        >
          <AddIcon aria-hidden="true" />
        </Button>
      </div>
    </header>
  )
})
