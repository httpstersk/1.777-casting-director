"use client"

import {
  ArrowsCounterClockwise,
  Check,
  Plus,
} from "@phosphor-icons/react"
import { useAtomValue } from "jotai"
import { memo } from "react"

import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import {
  burstRunAtom,
  type CanvasStepId,
  castingRunAtom,
  characterSheetsStateMapAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieImageAtom,
} from "@/lib/atoms"
import { STEP_GROUP_SPECS } from "@/lib/canvas/layout"
import { cn } from "@/lib/utils"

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
 * Provides sidebar toggle, active thread title, 5 step navigation pills
 * (`01`–`05`, each gliding the camera to its group), and thread actions.
 */
export const CanvasTopBar = memo(function CanvasTopBar({
  activeThreadTitle,
  onCreateThread,
  onFocusStep,
  onReset,
}: CanvasTopBarProps) {
  const selfieImage = useAtomValue(selfieImageAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const sheetsMap = useAtomValue(characterSheetsStateMapAtom)
  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const burstRun = useAtomValue(burstRunAtom)

  const selectedCount = selectedVariantNumbers.length
  const readyVariantsCount =
    castingRun?.variants.filter(
      (v) => v.status === "ready" && Boolean(v.imageUrl)
    ).length ?? 0
  const readySheetsCount = selectedVariantNumbers.filter(
    (num) =>
      sheetsMap[num]?.status === "ready" && Boolean(sheetsMap[num]?.sheetImageUrl)
  ).length
  const pendingSheetsCount = selectedVariantNumbers.filter(
    (num) => sheetsMap[num]?.status === "pending"
  ).length
  const readyBurstsCount =
    burstRun?.bursts.filter(
      (b) => b.status === "ready" && Boolean(b.videoUrl)
    ).length ?? 0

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
          readyVariantsCount > 0 ? `${readyVariantsCount}/10` : undefined,
        isBusy,
        isCompleted: readyVariantsCount > 0 && !isBusy,
      }
    }
    if (stepId === "sheets") {
      const isBusy = pendingSheetsCount > 0
      return {
        badge:
          selectedCount > 0
            ? `${readySheetsCount}/${selectedCount}`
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
    const isBusy =
      burstRun?.status === "waiting" ||
      burstRun?.status === "directing" ||
      burstRun?.status === "generating"
    return {
      badge: readyBurstsCount > 0 ? `${readyBurstsCount}/6` : undefined,
      isBusy,
      isCompleted: readyBurstsCount > 0 && !isBusy,
    }
  }

  return (
    <header className="pointer-events-none absolute top-3 right-3 left-3 z-20 flex flex-wrap items-center justify-between gap-2">
      {/* Left Cluster: Sidebar Trigger + Brand + Thread Title */}
      <div className="pointer-events-auto flex h-10 items-center gap-2 rounded-lg border border-border bg-card/90 px-2.5 shadow-xs backdrop-blur-md">
        <SidebarTrigger className="-ml-0.5 text-muted-foreground hover:text-foreground" />
        <Separator className="h-4" orientation="vertical" />
        <span className="font-mono text-xs font-medium text-muted-foreground">
          1.777
        </span>
        <span aria-hidden="true" className="text-border">
          /
        </span>
        <span className="max-w-[180px] truncate text-xs font-medium text-foreground sm:max-w-[240px]">
          {activeThreadTitle}
        </span>
      </div>

      {/* Center Cluster: 5 Step Navigation Pills (1-5 hotkeys) */}
      <nav
        aria-label="Canvas pipeline step groups"
        className="pointer-events-auto flex items-center gap-1 rounded-lg border border-border bg-card/90 p-1 shadow-xs backdrop-blur-md"
      >
        {STEP_GROUP_SPECS.map((spec) => {
          const { badge, isBusy, isCompleted } = getStepStatus(spec.stepId)

          return (
            <button
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs transition-all hover:bg-secondary active:scale-[0.97]",
                isBusy
                  ? "bg-signal/12 text-foreground"
                  : "text-foreground"
              )}
              key={spec.stepId}
              onClick={() => onFocusStep(spec.stepId)}
              title={`Focus ${spec.code} · ${spec.title} (Shortcut: ${Number(spec.code)})`}
              type="button"
            >
              {isBusy ? (
                <progress
                  aria-label={`${spec.title} in progress`}
                  className="loading-spinner"
                />
              ) : isCompleted ? (
                <Check
                  aria-hidden="true"
                  className="size-3 text-signal"
                  weight="bold"
                />
              ) : (
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {spec.code}
                </span>
              )}
              <span className="font-medium">{spec.title}</span>
              {badge && (
                <span className="rounded-sm bg-secondary px-1 py-0.25 font-mono text-[10px] text-muted-foreground tabular-nums">
                  {badge}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Right Cluster: New Thread + Reset */}
      <div className="pointer-events-auto flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card/90 px-2 shadow-xs backdrop-blur-md">
        <button
          className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          onClick={onCreateThread}
          type="button"
        >
          <Plus aria-hidden="true" className="size-3.5" />
          <span className="hidden sm:inline">New</span>
        </button>

        <Separator className="h-4" orientation="vertical" />

        <button
          className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          onClick={onReset}
          type="button"
        >
          <ArrowsCounterClockwise aria-hidden="true" className="size-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>
    </header>
  )
})
