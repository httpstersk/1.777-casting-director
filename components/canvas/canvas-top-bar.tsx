"use client"

import {
  ArrowRightIcon,
  ArrowsCounterClockwise,
  Plus,
} from "@phosphor-icons/react"
import { useAtomValue } from "jotai"
import { Fragment, memo } from "react"

import {
  type PipelineCounts,
  usePipelineCounts,
} from "@/components/canvas/use-pipeline-counts"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { type CanvasStepId, canvasFocusRequestAtom } from "@/lib/atoms"
import { STEP_GROUP_SPECS } from "@/lib/canvas/layout"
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
 * and quick thread actions.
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
      <div className="studio-flat-bar pointer-events-auto flex items-center gap-0.5 rounded-full p-0.5">
        <SidebarTrigger className="size-7 rounded-full bg-secondary/50 text-foreground transition-colors hover:bg-secondary/80" />
        <span className="h-7 max-w-[180px] truncate rounded-full bg-secondary/50 px-2.5 text-xs leading-7 font-semibold tracking-tight text-foreground sm:max-w-[240px]">
          {activeThreadTitle}
        </span>
      </div>

      {/* Center Cluster: 8 Step Navigation Pills (1-8 hotkeys) */}
      <nav
        aria-label="Canvas pipeline step groups"
        className="studio-flat-bar pointer-events-auto flex items-center gap-0.5 rounded-full p-0.5"
      >
        {STEP_GROUP_SPECS.map((spec, index) => {
          const { badge } = resolveTopBarStepStatus(spec.stepId, counts)
          const isActive = activeStepId === spec.stepId

          return (
            <Fragment key={spec.stepId}>
              {index > 0 && (
                <ArrowRightIcon
                  aria-hidden="true"
                  className="size-2.5 shrink-0 text-muted-foreground/60"
                />
              )}
              <button
                aria-current={isActive ? "step" : undefined}
                className={cn(
                  "flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold tracking-tight transition-[background-color,color,transform] duration-150 active:scale-[0.97]",
                  isActive
                    ? "bg-yellow-300 text-black"
                    : "bg-secondary/50 text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
                )}
                onClick={() => onFocusStep(spec.stepId)}
                title={`${spec.title} (Shortcut: ${Number(spec.code)})`}
                type="button"
              >
                <span>{spec.title}</span>
                {badge && (
                  <span
                    className={cn(
                      "font-dot text-[11px] tracking-wider tabular-nums",
                      isActive ? "text-black/60" : "text-muted-foreground"
                    )}
                  >
                    {badge}
                  </span>
                )}
              </button>
            </Fragment>
          )
        })}
      </nav>

      {/* Right Cluster: Bold Flat Circular Controls */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        <button
          aria-label="Reset current thread"
          className="studio-flat-bar inline-flex size-10 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.96]"
          onClick={onReset}
          title="Reset current thread"
          type="button"
        >
          <ArrowsCounterClockwise aria-hidden="true" className="size-4" />
        </button>

        <button
          aria-label="New thread"
          className="inline-flex size-10 items-center justify-center rounded-full bg-foreground text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.96]"
          onClick={onCreateThread}
          title="New thread"
          type="button"
        >
          <Plus aria-hidden="true" className="size-4" weight="bold" />
        </button>
      </div>
    </header>
  )
})
