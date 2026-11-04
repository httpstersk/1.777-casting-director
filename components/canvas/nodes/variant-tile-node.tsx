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
 * Step 02 · Single 3:4 portrait tile node (`Variant 01`–`Variant 10`) inside `group-casting`.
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
  const { isDirecting, startedAt: directingStartedAt } = useAtomValue(
    selectCastingDirectingState
  )
  const selfieImage = useAtomValue(selfieImageAtom)

  const isReady = Boolean(variant?.status === "ready" && variant.imageUrl)
  const isGenerating = variant?.status === "generating"
  const isError = variant?.status === "error"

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
        title: `Variant ${paddedNumber} — ${variant.label}`,
      })
    }
  }

  return (
    <div
      aria-label={
        variant
          ? `Variant ${paddedNumber}: ${variant.label}${isSelected ? " (Selected)" : ""}`
          : `Variant ${paddedNumber}`
      }
      aria-pressed={isReady ? isSelected : undefined}
      className={cn(
        "group relative flex h-full w-full flex-col overflow-hidden rounded-lg bg-card text-left transition-transform duration-150",
        isReady && "nodrag nopan cursor-pointer active:scale-[0.985]",
        isSelected
          ? "ring-2 ring-foreground"
          : "border border-border hover:border-foreground/40"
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

      {/* 3:4 Portrait Area */}
      <div className="relative aspect-[3/4] w-full overflow-hidden">
        {isReady && variant?.imageUrl ? (
          <>
            <ProgressiveImage
              alt={`Variant ${paddedNumber}: ${variant.label}`}
              height={576}
              sizes="240px"
              src={variant.imageUrl}
              width={432}
            />

            {/* Top-left selection badge */}
            <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
              <span
                className={cn(
                  "inline-flex h-6 items-center gap-1 rounded-sm px-1.5 font-mono text-[10px] font-medium tabular-nums transition-colors",
                  isSelected
                    ? "bg-foreground text-background"
                    : "bg-background/85 text-foreground backdrop-blur-xs"
                )}
              >
                {isSelected && (
                  <Check aria-hidden="true" className="size-3" weight="bold" />
                )}
                <span>{paddedNumber}</span>
              </span>

              {sheetEntry && sheetEntry.status !== "idle" && (
                <span className="inline-flex h-6 items-center gap-1 rounded-sm bg-background/85 px-1.5 font-mono text-[10px] text-foreground backdrop-blur-xs">
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      sheetEntry.status === "ready"
                        ? "bg-foreground"
                        : sheetEntry.status === "error"
                          ? "bg-destructive"
                          : "animate-pulse bg-signal"
                    )}
                  />
                  <span>
                    {sheetEntry.status === "ready"
                      ? "Sheet"
                      : sheetEntry.status === "error"
                        ? "Err"
                        : "3-Panel…"}
                  </span>
                </span>
              )}
            </div>

            {/* Top-right hover actions (Inspect + Regenerate) */}
            {isDetailVisible && (
              <div className="nodrag nopan absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                <button
                  aria-label={`Regenerate Variant ${paddedNumber}`}
                  className="inline-flex size-7 items-center justify-center rounded-md border border-border/80 bg-background/90 text-foreground backdrop-blur-xs transition-transform hover:bg-secondary active:scale-[0.96]"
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
                  aria-label={`Inspect Variant ${paddedNumber} full resolution`}
                  className="inline-flex size-7 items-center justify-center rounded-md border border-border/80 bg-background/90 text-foreground backdrop-blur-xs transition-transform hover:bg-secondary active:scale-[0.96]"
                  onClick={(event) => {
                    event.stopPropagation()
                    if (!variant.imageUrl) return
                    openLightbox({
                      aspectRatio: "3:4",
                      caption: `${variant.transformation} · ${variant.wardrobe}`,
                      prompt: variant.prompt,
                      src: variant.imageUrl,
                      title: `Variant ${paddedNumber} — ${variant.label}`,
                    })
                  }}
                  title="Inspect full resolution"
                  type="button"
                >
                  <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            )}
          </>
        ) : isGenerating && variant ? (
          <GeneratingPlaceholder
            aspectClassName="aspect-[3/4]"
            backdropImageUrl={selfieImage}
            code={paddedNumber}
            isDetailVisible={isDetailVisible}
            mode="generating"
            modelBadge="Nano Banana Pro"
            startedAt={variant.startedAt}
            subtitle={variant.transformation}
            title={variant.label}
          />
        ) : isDirecting ? (
          <GeneratingPlaceholder
            aspectClassName="aspect-[3/4]"
            backdropImageUrl={selfieImage}
            code={paddedNumber}
            isDetailVisible={isDetailVisible}
            mode="directing"
            modelBadge="Casting Director"
            startedAt={directingStartedAt}
            subtitle="Writing Identity Anchor & archetype…"
            title={`Variant ${paddedNumber}`}
          />
        ) : isError && variant ? (
          <GeneratingPlaceholder
            aspectClassName="aspect-[3/4]"
            code={paddedNumber}
            error={variant.error}
            isDetailVisible={isDetailVisible}
            mode="error"
            onRetry={() => void retryCastingVariant(variantNumber)}
            title={variant.label}
          />
        ) : (
          <GeneratingPlaceholder
            aspectClassName="aspect-[3/4]"
            code={paddedNumber}
            isDetailVisible={isDetailVisible}
            mode="idle"
            subtitle="3:4 Portrait Slot"
            title={`Variant ${paddedNumber}`}
          />
        )}
      </div>

      {/* Caption Footer */}
      <div className="flex flex-1 flex-col justify-center border-t border-border/70 px-3 py-2">
        <p className="truncate text-xs font-medium text-foreground">
          {variant?.label ?? `Variant ${paddedNumber}`}
        </p>
        {isDetailVisible && (
          <p className="truncate font-mono text-[10px] text-muted-foreground">
            {variant?.wardrobe ?? "Awaiting casting run"}
          </p>
        )}
      </div>
    </div>
  )
})
