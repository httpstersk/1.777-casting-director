"use client"

import { ArrowUpRight, Pause, Play } from "@phosphor-icons/react"
import { Handle, type NodeProps, Position } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import {
  burstRunAtom,
  castingRunAtom,
  characterSheetsStateMapAtom,
  directCastModeAtom,
  propSheetsAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieImageAtom,
} from "@/lib/atoms"
import type { StepGroupNodeData } from "@/lib/canvas/build-graph"
import { cn } from "@/lib/utils"

const propCountsAtom = selectAtom(
  propSheetsAtom,
  (sheets) => ({
    included: sheets.filter((sheet) => sheet.isIncluded).length,
    total: sheets.length,
  }),
  (a, b) => a.included === b.included && a.total === b.total
)

/**
 * Container node framing one of the 7 pipeline steps on the React Flow canvas.
 * Combines bold oversized grotesque typography with Nothing-style dot-matrix
 * status tags and flat matte surfaces (zero shadows, zero gradients).
 */
export const StepGroupNode = memo(function StepGroupNode({ data }: NodeProps) {
  const groupData = data as StepGroupNodeData
  const { stepId, title } = groupData
  const { confirmCastAndProceedToScene, pauseAllBursts, playAllBursts } =
    useCanvasActions()

  const selfieImage = useAtomValue(selfieImageAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const isDirectCast = useAtomValue(directCastModeAtom)
  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const sheetsMap = useAtomValue(characterSheetsStateMapAtom)
  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const propCounts = useAtomValue(propCountsAtom)
  const burstRun = useAtomValue(burstRunAtom)

  const readyVariantsCount =
    castingRun?.variants.filter(
      (v) => v.status === "ready" && Boolean(v.imageUrl)
    ).length ?? 0

  const selectedCount = selectedVariantNumbers.length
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
  const selectSets = Object.values(burstRun?.selects ?? {})
  const analysingSelectsCount = selectSets.filter(
    (set) => set?.status === "generating"
  ).length
  const selectedFramesCount = selectSets.reduce(
    (total, set) => total + (set?.frames.length ?? 0),
    0
  )

  let isUnlocked = false
  let isBusy = false
  let statusPill: string | null = null
  let isDimmed = false

  if (stepId === "reference") {
    isUnlocked = true
  } else if (stepId === "casting") {
    isUnlocked = Boolean(selfieImage || castingRun)
    isBusy =
      castingRun?.status === "directing" || castingRun?.status === "generating"
    if (isDirectCast) {
      statusPill = "SKIPPED"
      isDimmed = true
    } else if (castingRun?.status === "directing") {
      statusPill = "DIRECTING"
    } else if (castingRun?.status === "generating") {
      statusPill = `${readyVariantsCount}/10`
    } else if (selectedCount > 0) {
      statusPill = `${selectedCount} SELECTED`
    }
  } else if (stepId === "sheets") {
    isUnlocked = selectedCount > 0
    isBusy = pendingSheetsCount > 0
    if (isBusy) {
      statusPill = `${readySheetsCount}/${selectedCount}`
    } else if (selectedCount > 0) {
      statusPill = `${readySheetsCount} READY`
    }
  } else if (stepId === "scene") {
    isUnlocked = selectedCount > 0 || Boolean(sceneStillImage)
  } else if (stepId === "props") {
    isUnlocked =
      selectedCount > 0 || Boolean(sceneStillImage) || propCounts.total > 0
    if (propCounts.total > 0) {
      statusPill = `${propCounts.included}/${propCounts.total} INCLUDED`
    }
  } else if (stepId === "bursts") {
    isUnlocked = Boolean((selectedCount > 0 && sceneStillImage) || burstRun)
    isBusy =
      burstRun?.status === "waiting" ||
      burstRun?.status === "directing" ||
      burstRun?.status === "generating"
    if (burstRun?.status === "waiting" || burstRun?.status === "directing") {
      statusPill = "STAGING"
    } else if (burstRun?.status === "generating") {
      statusPill = `${readyBurstsCount}/6`
    }
  } else if (stepId === "selects") {
    isUnlocked = readyBurstsCount > 0 || selectSets.length > 0
    isBusy = analysingSelectsCount > 0
    if (isBusy) {
      statusPill = `ANALYSING ${analysingSelectsCount}`
    } else if (selectedFramesCount > 0) {
      statusPill = `${selectedFramesCount} SELECTS`
    }
  }

  return (
    <div
      className={cn(
        "relative h-full w-full transition-opacity duration-200",
        isUnlocked && !isDimmed
          ? "studio-group-surface"
          : "studio-group-locked opacity-60"
      )}
    >
      {stepId !== "reference" && (
        <Handle
          isConnectable={false}
          position={Position.Left}
          style={{ top: 38 }}
          type="target"
        />
      )}
      {stepId !== "selects" && (
        <Handle
          isConnectable={false}
          position={Position.Right}
          style={{ top: 38 }}
          type="source"
        />
      )}

      {/* Bold Architectural Group Header */}
      <div className="flex h-[74px] items-center justify-between gap-4 border-b border-border px-6">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2 className="truncate text-[26px] leading-none font-bold tracking-[-0.04em] text-foreground">
            {title}
          </h2>

          {statusPill && (
            <span className="inline-flex items-center gap-1.5 font-dot text-xs tracking-[0.1em] text-muted-foreground uppercase tabular-nums">
              {isBusy && (
                <span
                  aria-hidden="true"
                  className="size-2 animate-pulse rounded-full bg-signal"
                />
              )}
              <span>{statusPill}</span>
            </span>
          )}
        </div>

        {/* Contextual Group Header Actions */}
        <div className="nodrag nopan flex shrink-0 items-center gap-2">
          {stepId === "casting" && selectedCount > 0 && !isDirectCast && (
            <button
              className="inline-flex h-9 items-center gap-2 rounded-full bg-foreground pr-1.5 pl-4 text-xs font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.97]"
              onClick={confirmCastAndProceedToScene}
              type="button"
            >
              <span>Stage scene</span>
              <span className="inline-flex size-6 items-center justify-center rounded-full bg-background text-foreground">
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5"
                  weight="bold"
                />
              </span>
            </button>
          )}

          {stepId === "sheets" &&
            selectedCount > 0 &&
            readySheetsCount === selectedCount && (
              <button
                className="inline-flex h-9 items-center gap-2 rounded-full bg-foreground pr-1.5 pl-4 text-xs font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.97]"
                onClick={confirmCastAndProceedToScene}
                type="button"
              >
                <span>Stage scene</span>
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-background text-foreground">
                  <ArrowUpRight
                    aria-hidden="true"
                    className="size-3.5"
                    weight="bold"
                  />
                </span>
              </button>
            )}

          {stepId === "bursts" && readyBurstsCount > 0 && (
            <div className="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-xl bg-secondary">
              <button
                aria-label="Play all bursts"
                className="inline-flex h-8 items-center justify-center gap-1.5 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent"
                onClick={playAllBursts}
                type="button"
              >
                <Play aria-hidden="true" className="size-3" weight="fill" />
                <span>Play</span>
              </button>
              <button
                aria-label="Pause all bursts"
                className="inline-flex h-8 items-center justify-center gap-1.5 px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                onClick={pauseAllBursts}
                type="button"
              >
                <Pause aria-hidden="true" className="size-3" weight="fill" />
                <span>Pause</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
})
