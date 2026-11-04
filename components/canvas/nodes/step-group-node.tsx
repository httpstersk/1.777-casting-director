"use client"

import {
  ArrowRight,
  Check,
  Info,
  Pause,
  Play,
} from "@phosphor-icons/react"
import { Handle, type NodeProps, Position } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import {
  burstRunAtom,
  castingRunAtom,
  characterSheetsStateMapAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieImageAtom,
} from "@/lib/atoms"
import type { StepGroupNodeData } from "@/lib/canvas/build-graph"
import { cn } from "@/lib/utils"

/**
 * Container node framing one of the 5 pipeline steps (`01 · Reference` through `05 · Bursts`)
 * on the React Flow canvas. Renders the step code, title, live status badge,
 * contextual group actions, and ghost dashed outline when locked.
 */
export const StepGroupNode = memo(function StepGroupNode({ data }: NodeProps) {
  const groupData = data as StepGroupNodeData
  const { stepId, code, title, modelLabel } = groupData
  const { confirmCastAndProceedToScene, pauseAllBursts, playAllBursts } =
    useCanvasActions()

  const selfieImage = useAtomValue(selfieImageAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const sheetsMap = useAtomValue(characterSheetsStateMapAtom)
  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const burstRun = useAtomValue(burstRunAtom)

  const readyVariantsCount =
    castingRun?.variants.filter(
      (v) => v.status === "ready" && Boolean(v.imageUrl)
    ).length ?? 0

  const selectedCount = selectedVariantNumbers.length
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

  let isUnlocked = false
  let isBusy = false
  let isCompleted = false
  let statusBadge = modelLabel

  if (stepId === "reference") {
    isUnlocked = true
    isCompleted = Boolean(selfieImage)
    statusBadge = selfieImage ? "Portrait ready" : modelLabel
  } else if (stepId === "casting") {
    isUnlocked = Boolean(selfieImage || castingRun)
    isBusy =
      castingRun?.status === "directing" || castingRun?.status === "generating"
    isCompleted = readyVariantsCount > 0 && !isBusy
    if (castingRun?.status === "directing") {
      statusBadge = castingRun.message ?? "Directing cast…"
    } else if (castingRun?.status === "generating") {
      statusBadge = `Rendering ${readyVariantsCount}/10 portraits`
    } else if (readyVariantsCount > 0) {
      statusBadge = `${readyVariantsCount}/10 ready · ${selectedCount} cast`
    }
  } else if (stepId === "sheets") {
    isUnlocked = selectedCount > 0
    isBusy = pendingSheetsCount > 0
    isCompleted = selectedCount > 0 && readySheetsCount === selectedCount
    if (selectedCount > 0) {
      statusBadge = `${readySheetsCount}/${selectedCount} sheets ready`
    }
  } else if (stepId === "scene") {
    isUnlocked = selectedCount > 0 || Boolean(sceneStillImage)
    isCompleted = Boolean(sceneStillImage && selectedCount > 0)
    statusBadge = sceneStillImage ? "@Image 1 staged" : modelLabel
  } else if (stepId === "bursts") {
    isUnlocked = Boolean(
      (selectedCount > 0 && sceneStillImage) || burstRun
    )
    isBusy =
      burstRun?.status === "waiting" ||
      burstRun?.status === "directing" ||
      burstRun?.status === "generating"
    isCompleted = readyBurstsCount > 0 && !isBusy
    if (burstRun?.status === "waiting" || burstRun?.status === "directing") {
      statusBadge = burstRun.message ?? "Staging camera bursts…"
    } else if (burstRun?.status === "generating") {
      statusBadge = `Rendering ${readyBurstsCount}/6 bursts`
    } else if (readyBurstsCount > 0) {
      statusBadge = `${readyBurstsCount}/6 clips ready`
    }
  }

  return (
    <div
      className={cn(
        "relative h-full w-full rounded-xl transition-opacity duration-200",
        isUnlocked
          ? "border border-border bg-card/75 shadow-xs backdrop-blur-xs"
          : "border border-dashed border-border/80 bg-card/30 opacity-65"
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
      {stepId !== "bursts" && (
        <Handle
          isConnectable={false}
          position={Position.Right}
          style={{ top: 38 }}
          type="source"
        />
      )}

      {/* Group Header Bar */}
      <div className="flex h-[68px] items-center justify-between gap-4 border-b border-border/70 px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "inline-flex size-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-medium tabular-nums",
              isBusy
                ? "bg-signal text-white"
                : isCompleted
                  ? "bg-foreground text-background"
                  : "border border-border bg-secondary text-muted-foreground"
            )}
          >
            {isCompleted && !isBusy ? (
              <Check aria-hidden="true" className="size-3.5" weight="bold" />
            ) : (
              code
            )}
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-medium text-foreground">
                {title}
              </h2>
              <span className="hidden rounded-sm border border-border/70 bg-secondary/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
                {modelLabel}
              </span>
            </div>
            <p className="truncate font-mono text-[11px] text-muted-foreground tabular-nums">
              {statusBadge}
            </p>
          </div>
        </div>

        {/* Contextual Group Header Actions */}
        <div className="nodrag nopan flex shrink-0 items-center gap-2">
          {stepId === "casting" && castingRun?.identityAnchor && (
            <details className="relative">
              <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border border-border bg-background px-2.5 font-mono text-xs text-muted-foreground transition-colors select-none hover:bg-secondary hover:text-foreground">
                <Info aria-hidden="true" className="size-3.5" />
                <span>Identity Anchor</span>
              </summary>
              <div className=" absolute top-10 right-0 z-50 w-[420px] space-y-2 rounded-lg border border-border bg-popover p-3.5 text-xs text-popover-foreground shadow-lg">
                {castingRun.coherenceNote && (
                  <div>
                    <p className="font-mono text-[10px] text-muted-foreground uppercase">
                      World & Film Look
                    </p>
                    <p className="mt-0.5 font-medium text-foreground">
                      {castingRun.coherenceNote}
                    </p>
                  </div>
                )}
                {castingRun.referenceRead && (
                  <div>
                    <p className="font-mono text-[10px] text-muted-foreground uppercase">
                      Forensic Read
                    </p>
                    <p className="mt-0.5 text-muted-foreground">
                      {castingRun.referenceRead}
                    </p>
                  </div>
                )}
                <div>
                  <p className="font-mono text-[10px] text-muted-foreground uppercase">
                    Verbatim Identity Anchor
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] leading-relaxed text-foreground">
                    {castingRun.identityAnchor}
                  </p>
                </div>
              </div>
            </details>
          )}

          {stepId === "casting" && selectedCount > 0 && (
            <button
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-foreground px-3 text-xs font-medium text-background transition-transform hover:bg-foreground/90 active:scale-[0.97]"
              onClick={confirmCastAndProceedToScene}
              type="button"
            >
              <span>Stage Scene ({selectedCount})</span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </button>
          )}

          {stepId === "bursts" && burstRun?.sceneLock && (
            <details className="relative">
              <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border border-border bg-background px-2.5 font-mono text-xs text-muted-foreground transition-colors select-none hover:bg-secondary hover:text-foreground">
                <Info aria-hidden="true" className="size-3.5" />
                <span>Scene Lock</span>
              </summary>
              <div className="absolute top-10 right-0 z-50 w-[420px] space-y-2 rounded-lg border border-border bg-popover p-3.5 text-xs text-popover-foreground shadow-lg">
                <div>
                  <p className="font-mono text-[10px] text-muted-foreground uppercase">
                    Scene Lock
                  </p>
                  <p className="mt-0.5 font-medium text-foreground">
                    {burstRun.sceneLock}
                  </p>
                </div>
                {burstRun.runOrder && (
                  <div>
                    <p className="font-mono text-[10px] text-muted-foreground uppercase">
                      Recommended Run Order
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      {burstRun.runOrder}
                    </p>
                  </div>
                )}
              </div>
            </details>
          )}

          {stepId === "bursts" && readyBurstsCount > 0 && (
            <div className="flex items-center gap-1">
              <button
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-transform hover:bg-secondary active:scale-[0.97]"
                onClick={playAllBursts}
                type="button"
              >
                <Play aria-hidden="true" className="size-3" weight="fill" />
                <span>Play All</span>
              </button>
              <button
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-transform hover:bg-secondary active:scale-[0.97]"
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
