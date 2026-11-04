"use client"

import {
  ArrowCounterClockwise,
  ArrowsOutSimple,
  UsersThree,
} from "@phosphor-icons/react"
import { Handle, type NodeProps, Position } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo, useRef } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { GeneratingPlaceholder } from "@/components/canvas/media/generating-placeholder"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { getSheetStateEntryAtom, getVariantItemAtom } from "@/lib/atoms"
import type { SheetTileNodeData } from "@/lib/canvas/build-graph"
import { formatCharacterLabel } from "@/lib/pipeline/constants"

/**
 * Empty-state card rendered inside `Sheets` when no cast members
 * have been selected yet in Casting.
 */
export const SheetsEmptyNode = memo(function SheetsEmptyNode() {
  return (
    <div className="studio-tile flex h-full w-full flex-col items-center justify-center gap-3.5 p-6 text-center select-none">
      <div className="flex size-14 items-center justify-center rounded-full bg-foreground text-background">
        <UsersThree aria-hidden="true" className="size-5" weight="bold" />
      </div>
      <div className="max-w-[240px] space-y-1">
        <p className="text-sm font-bold tracking-[-0.02em] text-foreground">
          Select your cast
        </p>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Pick portraits in Casting to generate full-body turnarounds.
        </p>
      </div>
    </div>
  )
})

/**
 * Step 03 · 16:9 Three-Panel Body Composite character sheet tile node inside `group-sheets`.
 */
export const SheetTileNode = memo(function SheetTileNode({ data }: NodeProps) {
  const { castIndex, variantNumber } = data as SheetTileNodeData
  const paddedNumber = String(variantNumber).padStart(2, "0")
  const imageRefTag = `@Image ${castIndex + 2}`

  const { openLightbox, retryCharacterSheet } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const variant = useAtomValue(getVariantItemAtom(variantNumber))
  const sheetEntry = useAtomValue(getSheetStateEntryAtom(variantNumber))
  const startedAtRef = useRef<number>(Date.now())

  const isReady = Boolean(
    sheetEntry?.status === "ready" && sheetEntry.sheetImageUrl
  )
  const isError = sheetEntry?.status === "error"
  const label =
    sheetEntry?.label ?? variant?.label ?? formatCharacterLabel(variantNumber)

  function handleInspect() {
    if (!sheetEntry?.sheetImageUrl) return
    openLightbox({
      aspectRatio: "16:9",
      caption: imageRefTag,
      prompt: sheetEntry.prompt,
      src: sheetEntry.sheetImageUrl,
      title: label,
    })
  }

  return (
    <div
      className="studio-tile group relative flex h-full w-full flex-col overflow-hidden text-left"
      onDoubleClick={isReady ? handleInspect : undefined}
    >
      <Handle
        isConnectable={false}
        position={Position.Left}
        style={{ top: "50%" }}
        type="target"
      />

      {isReady && sheetEntry?.sheetImageUrl ? (
        <>
          {/* 16:9 Three-Panel Composite Area */}
          <div className="relative aspect-video w-full overflow-hidden">
            <ProgressiveImage
              alt={`Character sheet for ${label}`}
              height={450}
              sizes="400px"
              src={sheetEntry.sheetImageUrl}
              width={800}
            />

            <div className="pointer-events-none absolute top-2.5 left-2.5">
              <span className="inline-flex h-6 items-center rounded-full bg-foreground px-2.5 font-dot text-[11px] tracking-wider text-background uppercase tabular-nums">
                {imageRefTag}
              </span>
            </div>

            {isDetailVisible && (
              <div className="nodrag nopan absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                <button
                  aria-label={`Regenerate character sheet for ${label}`}
                  className="studio-flat-bar inline-flex size-7 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.95]"
                  onClick={(event) => {
                    event.stopPropagation()
                    startedAtRef.current = Date.now()
                    retryCharacterSheet(variantNumber)
                  }}
                  title="Regenerate sheet"
                  type="button"
                >
                  <ArrowCounterClockwise
                    aria-hidden="true"
                    className="size-3.5"
                  />
                </button>
                <button
                  aria-label={`Inspect character sheet for ${label}`}
                  className="inline-flex size-7 items-center justify-center rounded-full bg-foreground text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.95]"
                  onClick={(event) => {
                    event.stopPropagation()
                    handleInspect()
                  }}
                  title="Expand"
                  type="button"
                >
                  <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Minimal Footer Bar */}
          <div className="flex flex-1 items-center justify-between gap-2 px-3.5 py-2">
            <p className="truncate text-xs font-bold tracking-[-0.02em] text-foreground">
              {label}
            </p>
            <span className="shrink-0 font-dot text-[11px] tracking-wider text-muted-foreground tabular-nums">
              {paddedNumber}
            </span>
          </div>
        </>
      ) : isError ? (
        <GeneratingPlaceholder
          aspectClassName="h-full"
          code={imageRefTag}
          error={sheetEntry?.error}
          isDetailVisible={isDetailVisible}
          mode="error"
          onRetry={() => {
            startedAtRef.current = Date.now()
            retryCharacterSheet(variantNumber)
          }}
          title={label}
        />
      ) : (
        <GeneratingPlaceholder
          aspectClassName="h-full"
          backdropImageUrl={variant?.imageUrl}
          code={imageRefTag}
          isDetailVisible={isDetailVisible}
          mode="generating"
          startedAt={startedAtRef.current}
          subtitle="Compositing turnaround…"
          title={label}
        />
      )}
    </div>
  )
})
