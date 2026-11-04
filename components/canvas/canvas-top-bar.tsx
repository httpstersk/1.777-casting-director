"use client"

import {
  ArrowRightIcon,
  ArrowsCounterClockwise,
  Plus,
} from "@phosphor-icons/react"
import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { Fragment, memo } from "react"

import { SidebarTrigger } from "@/components/ui/sidebar"
import {
  burstRunAtom,
  type CanvasStepId,
  canvasFocusRequestAtom,
  castingRunAtom,
  characterSheetsStateMapAtom,
  directCastModeAtom,
  propSheetsAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieImageAtom,
} from "@/lib/atoms"
import { STEP_GROUP_SPECS } from "@/lib/canvas/layout"
import { cn } from "@/lib/utils"

const includedPropCountAtom = selectAtom(
  propSheetsAtom,
  (sheets) => sheets.filter((sheet) => sheet.isIncluded).length
)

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
 * Provides sidebar toggle, active thread title, 7 step navigation pills,
 * and quick thread actions.
 */
export const CanvasTopBar = memo(function CanvasTopBar({
  activeThreadTitle,
  onCreateThread,
  onFocusStep,
  onReset,
}: CanvasTopBarProps) {
  const selfieImage = useAtomValue(selfieImageAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const isDirectCast = useAtomValue(directCastModeAtom)
  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const sheetsMap = useAtomValue(characterSheetsStateMapAtom)
  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const includedPropCount = useAtomValue(includedPropCountAtom)
  const burstRun = useAtomValue(burstRunAtom)
  const focusRequest = useAtomValue(canvasFocusRequestAtom)

  const selectedCount = selectedVariantNumbers.length
  const readyVariantsCount =
    castingRun?.variants.filter(
      (v) => v.status === "ready" && Boolean(v.imageUrl)
    ).length ?? 0
  const readySheetsCount = selectedVariantNumbers.filter(
    (num) =>
      sheetsMap[num]?.status === "ready" &&
      Boolean(sheetsMap[num]?.sheetImageUrl)
  ).length
  const pendingSheetsCount = selectedVariantNumbers.filter(
    (num) => sheetsMap[num]?.status === "pending"
  ).length
  const readyBurstsCount =
    burstRun?.bursts.filter((b) => b.status === "ready" && Boolean(b.videoUrl))
      .length ?? 0

  const activeStepId: CanvasStepId =
    focusRequest?.stepId ??
    (burstRun
      ? "bursts"
      : sceneStillImage
        ? "scene"
        : selectedCount > 0
          ? "sheets"
          : castingRun
            ? "casting"
            : "reference")

  function getStepStatus(stepId: CanvasStepId): {
    badge?: string
    isBusy: boolean
    isCompleted: boolean
  } {
    if (stepId === "reference") {
      return {
        isBusy: false,
        isCompleted: Boolean(selfieImage),
      }
    }
    if (stepId === "casting") {
      const isBusy =
        castingRun?.status === "directing" ||
        castingRun?.status === "generating"
      return {
        badge:
          isBusy && readyVariantsCount > 0
            ? `${readyVariantsCount}/10`
            : undefined,
        isBusy,
        isCompleted: !isDirectCast && readyVariantsCount > 0 && !isBusy,
      }
    }
    if (stepId === "sheets") {
      const isBusy = pendingSheetsCount > 0
      return {
        badge:
          selectedCount > 0
            ? isBusy
              ? `${readySheetsCount}/${selectedCount}`
              : `${selectedCount}`
            : undefined,
        isBusy,
        isCompleted: selectedCount > 0 && readySheetsCount === selectedCount,
      }
    }
    if (stepId === "scene") {
      return {
        isBusy: false,
        isCompleted: Boolean(sceneStillImage && selectedCount > 0),
      }
    }
    if (stepId === "props") {
      return {
        badge: includedPropCount > 0 ? `${includedPropCount}` : undefined,
        isBusy: false,
        isCompleted: includedPropCount > 0,
      }
    }
    if (stepId === "selects") {
      const selectSets = Object.values(burstRun?.selects ?? {})
      const selectedFramesCount = selectSets.reduce(
        (total, set) => total + (set?.frames.length ?? 0),
        0
      )
      const isBusy = selectSets.some((set) => set?.status === "generating")
      return {
        badge: selectedFramesCount > 0 ? `${selectedFramesCount}` : undefined,
        isBusy,
        isCompleted: selectedFramesCount > 0 && !isBusy,
      }
    }
    const isBusy =
      burstRun?.status === "waiting" ||
      burstRun?.status === "directing" ||
      burstRun?.status === "generating"
    return {
      badge:
        isBusy && readyBurstsCount > 0 ? `${readyBurstsCount}/6` : undefined,
      isBusy,
      isCompleted: readyBurstsCount > 0 && !isBusy,
    }
  }

  return (
    <header className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2">
      {/* Left Cluster: Sidebar Trigger + Thread Title */}
      <div className="studio-flat-bar pointer-events-auto flex h-10 items-center gap-2 rounded-full pr-4 pl-1.5">
        <SidebarTrigger className="size-7 rounded-full bg-secondary text-foreground transition-colors hover:bg-accent" />
        <span className="max-w-[180px] truncate text-xs font-semibold tracking-tight text-foreground sm:max-w-[240px]">
          {activeThreadTitle}
        </span>
      </div>

      {/* Center Cluster: 7 Step Navigation Pills (1-7 hotkeys) */}
      <nav
        aria-label="Canvas pipeline step groups"
        className="studio-flat-bar pointer-events-auto flex items-center gap-1 rounded-full p-1"
      >
        {STEP_GROUP_SPECS.map((spec, index) => {
          const { badge, isBusy, isCompleted } = getStepStatus(spec.stepId)
          const isActive = activeStepId === spec.stepId

          return (
            <Fragment key={spec.stepId}>
              {index > 0 && (
                <ArrowRightIcon
                  aria-hidden="true"
                  className="size-3 shrink-0 text-muted-foreground/60"
                />
              )}
              <button
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold tracking-tight transition-[background-color,color,transform] duration-150 active:scale-[0.97]",
                  isActive
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
                onClick={() => onFocusStep(spec.stepId)}
                title={`${spec.title} (Shortcut: ${Number(spec.code)})`}
                type="button"
              >
                {isBusy ? (
                  <span
                    aria-label={`${spec.title} in progress`}
                    className="size-2 animate-pulse rounded-full bg-signal"
                  />
                ) : (
                  isCompleted && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 rounded-full",
                        isActive ? "bg-background" : "bg-foreground"
                      )}
                    />
                  )
                )}
                <span>{spec.title}</span>
                {badge && (
                  <span
                    className={cn(
                      "font-dot text-[11px] tracking-wider tabular-nums",
                      isActive ? "text-background/75" : "text-muted-foreground"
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
