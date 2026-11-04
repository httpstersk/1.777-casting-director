"use client"

import {
  ArrowCounterClockwise,
  ArrowsOutSimple,
  Check,
} from "@phosphor-icons/react"
import { Handle, type NodeProps, Position } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { memo } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { GeneratingPlaceholder } from "@/components/canvas/media/generating-placeholder"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import {
  castingRunAtom,
  directCastModeAtom,
  getSheetStateEntryAtom,
  getVariantItemAtom,
  getVariantSelectedAtom,
  selfieImageAtom,
} from "@/lib/atoms"
import type { VariantTileNodeData } from "@/lib/canvas/build-graph"
import { cn } from "@/lib/utils"

const selectCastingDirectingState = selectAtom(
  castingRunAtom,
  (run) =>
    run?.status === "directing"
      ? { isDirecting: true, startedAt: run.startedAt }
      : { isDirecting: false, startedAt: undefined },
  (a, b) => a.isDirecting === b.isDirecting && a.startedAt === b.startedAt
)

/**
 * Step 02 · Single 3:4 portrait tile node (`01`–`10`) inside `group-casting`.
 *
 * Subscribes only to its own `variantNumber` atom slice so streaming completions
 * re-render only the finished tile.
 */
export const VariantTileNode = memo(function VariantTileNode({
  data,
}: NodeProps) {
  const { variantNumber } = data as VariantTileNodeData
  const paddedNumber = String(variantNumber).padStart(2, "0")

  const { openLightbox, retryCastingVariant, toggleVariantSelection } =
    useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const variant = useAtomValue(getVariantItemAtom(variantNumber))
  const isSelected = useAtomValue(getVariantSelectedAtom(variantNumber))
  const sheetEntry = useAtomValue(getSheetStateEntryAtom(variantNumber))
  const isDirectCast = useAtomValue(directCastModeAtom)
  const { isDirecting, startedAt: directingStartedAt } = useAtomValue(
    selectCastingDirectingState
  )
  const selfieImage = useAtomValue(selfieImageAtom)

  // While "Skip casting" is on (live switch state, not tied to a run), every
  // tile renders idle and non-interactive — the real portrait grid never runs.
  const isReady =
    !isDirectCast && Boolean(variant?.status === "ready" && variant.imageUrl)
  const isGenerating = !isDirectCast && variant?.status === "generating"
  const isError = !isDirectCast && variant?.status === "error"

  function handleCardClick() {
    if (variant && isReady) {
      toggleVariantSelection(variant)
    }
  }

  function handleCardDoubleClick() {
    if (variant && isReady && variant.imageUrl) {
      openLightbox({
        aspectRatio: "3:4",
        caption: `${variant.transformation} · ${variant.wardrobe}`,
        prompt: variant.prompt,
        src: variant.imageUrl,
        title: variant.label,
      })
    }
  }

  return (
    <div
      aria-label={
        !isDirectCast && variant
          ? `${variant.label}${isSelected ? " (Selected)" : ""}`
          : `Slot ${paddedNumber}`
      }
      aria-pressed={isReady ? isSelected : undefined}
      className={cn(
        "studio-tile group relative flex h-full w-full flex-col overflow-hidden text-left transition-transform duration-150",
        isReady && "nodrag nopan cursor-pointer active:scale-[0.985]",
        !isDirectCast && isSelected && "ring-2 ring-foreground"
      )}
      onClick={handleCardClick}
      onDoubleClick={handleCardDoubleClick}
      onKeyDown={(event) => {
        if (!isReady) return
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          handleCardClick()
        }
      }}
      role={isReady ? "button" : undefined}
      tabIndex={isReady ? 0 : -1}
    >
      <Handle
        isConnectable={false}
        position={Position.Right}
        style={{ opacity: isSelected ? 1 : 0, top: "50%" }}
        type="source"
      />

      {isReady && variant?.imageUrl ? (
        <>
          {/* 3:4 Portrait Area */}
          <div className="relative aspect-[3/4] w-full overflow-hidden">
            <ProgressiveImage
              alt={variant.label}
              height={576}
              sizes="240px"
              src={variant.imageUrl}
              width={432}
            />

            {/* Top-left selection badge */}
            <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
              <span
                className={cn(
                  "inline-flex h-6 items-center gap-1 rounded-full px-2.5 font-dot text-[11px] tracking-wider uppercase tabular-nums",
                  isSelected
                    ? "bg-foreground text-background"
                    : "studio-flat-bar text-foreground"
                )}
              >
                {isSelected && (
                  <Check aria-hidden="true" className="size-3" weight="bold" />
                )}
                <span>{paddedNumber}</span>
              </span>

              {sheetEntry && sheetEntry.status !== "idle" && (
                <span className="studio-flat-bar inline-flex size-6 items-center justify-center rounded-full">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      sheetEntry.status === "ready"
                        ? "bg-foreground"
                        : sheetEntry.status === "error"
                          ? "bg-destructive"
                          : "animate-pulse bg-signal"
                    )}
                  />
                </span>
              )}
            </div>

            {/* Top-right hover actions (Inspect + Regenerate) */}
            {isDetailVisible && (
              <div className="nodrag nopan absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                <button
                  aria-label={`Regenerate ${variant.label}`}
                  className="studio-flat-bar inline-flex size-7 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.95]"
                  onClick={(event) => {
                    event.stopPropagation()
                    void retryCastingVariant(variantNumber)
                  }}
                  title="Regenerate portrait"
                  type="button"
                >
                  <ArrowCounterClockwise
                    aria-hidden="true"
                    className="size-3.5"
                  />
                </button>
                <button
                  aria-label={`Inspect ${variant.label}`}
                  className="inline-flex size-7 items-center justify-center rounded-full bg-foreground text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.95]"
                  onClick={(event) => {
                    event.stopPropagation()
                    if (!variant.imageUrl) return
                    openLightbox({
                      aspectRatio: "3:4",
                      caption: `${variant.transformation} · ${variant.wardrobe}`,
                      prompt: variant.prompt,
                      src: variant.imageUrl,
                      title: variant.label,
                    })
                  }}
                  title="Expand"
                  type="button"
                >
                  <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Minimal Caption Footer */}
          <div className="flex flex-1 flex-col justify-center px-3.5 py-2">
            <p className="truncate text-xs font-bold tracking-[-0.02em] text-foreground">
              {variant.label}
            </p>
            {isDetailVisible && (
              <p className="truncate text-[11px] text-muted-foreground">
                {variant.wardrobe}
              </p>
            )}
          </div>
        </>
      ) : isGenerating && variant ? (
        <GeneratingPlaceholder
          aspectClassName="h-full"
          backdropImageUrl={selfieImage}
          code={paddedNumber}
          isDetailVisible={isDetailVisible}
          mode="generating"
          startedAt={variant.startedAt}
          subtitle={variant.transformation}
          title={variant.label}
        />
      ) : isDirecting ? (
        <GeneratingPlaceholder
          aspectClassName="h-full"
          backdropImageUrl={selfieImage}
          code={paddedNumber}
          isDetailVisible={isDetailVisible}
          mode="directing"
          startedAt={directingStartedAt}
          subtitle="Designing look…"
        />
      ) : isError && variant ? (
        <GeneratingPlaceholder
          aspectClassName="h-full"
          code={paddedNumber}
          error={variant.error}
          isDetailVisible={isDetailVisible}
          mode="error"
          onRetry={() => void retryCastingVariant(variantNumber)}
          title={variant.label}
        />
      ) : (
        <GeneratingPlaceholder
          aspectClassName="h-full"
          code={paddedNumber}
          isDetailVisible={isDetailVisible}
          mode="idle"
        />
      )}
    </div>
  )
})
