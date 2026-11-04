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

/**
 * Empty-state card rendered inside `03 · Character Sheets` when no cast members
 * have been selected yet in Group 02.
 */
export const SheetsEmptyNode = memo(function SheetsEmptyNode() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-background/40 p-6 text-center select-none">
      <div className="flex size-10 items-center justify-center rounded-md border border-border bg-secondary text-muted-foreground">
        <UsersThree aria-hidden="true" className="size-4" />
      </div>
      <div className="max-w-[280px] space-y-1">
        <p className="text-xs font-medium text-foreground">
          Select cast members in Group 02
        </p>
        <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">
          Clicking any portrait variant immediately dispatches a background 16:9
          Three-Panel Body Composite (Front · Rear · Portrait) with GPT Image
          2.5 Sunburst.
        </p>
      </div>
    </div>
  )
})

/**
 * Step 03 · 16:9 Three-Panel Body Composite character sheet tile node inside `group-sheets`.
 * Uses the selected variant's 3:4 portrait as a blurred backdrop while generating.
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
  const label = sheetEntry?.label ?? variant?.label ?? `Variant ${paddedNumber}`

  function handleInspect() {
    if (!sheetEntry?.sheetImageUrl) return
    openLightbox({
      aspectRatio: "16:9",
      caption: `${imageRefTag} · Three-Panel Body Composite (Variant ${paddedNumber})`,
      prompt: sheetEntry.prompt,
      src: sheetEntry.sheetImageUrl,
      title: `${label} — Character Sheet`,
    })
  }

  return (
    <div
      className="group relative flex h-full w-full flex-col overflow-hidden rounded-lg border border-border bg-card text-left"
      onDoubleClick={isReady ? handleInspect : undefined}
    >
      <Handle
        isConnectable={false}
        position={Position.Left}
        style={{ top: "50%" }}
        type="target"
      />

      {/* 16:9 Three-Panel Composite Area */}
      <div className="relative aspect-video w-full overflow-hidden">
        {isReady && sheetEntry?.sheetImageUrl ? (
          <>
            <ProgressiveImage
              alt={`Character sheet for ${label}`}
              height={450}
              sizes="400px"
              src={sheetEntry.sheetImageUrl}
              width={800}
            />

            <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
              <span className="inline-flex h-6 items-center rounded-sm bg-foreground px-1.5 font-mono text-[10px] font-medium text-background tabular-nums">
                {imageRefTag}
              </span>
              <span className="inline-flex h-6 items-center rounded-sm bg-background/85 px-1.5 font-mono text-[10px] text-foreground backdrop-blur-xs">
                Variant {paddedNumber}
              </span>
            </div>

            {isDetailVisible && (
              <div className="nodrag nopan absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
                <button
                  aria-label={`Regenerate character sheet for ${label}`}
                  className="inline-flex size-7 items-center justify-center rounded-md border border-border/80 bg-background/90 text-foreground backdrop-blur-xs transition-transform hover:bg-secondary active:scale-[0.96]"
                  onClick={(event) => {
                    event.stopPropagation()
                    startedAtRef.current = Date.now()
                    retryCharacterSheet(variantNumber)
                  }}
                  title="Regenerate character sheet"
                  type="button"
                >
                  <ArrowCounterClockwise
                    aria-hidden="true"
                    className="size-3.5"
                  />
                </button>
                <button
                  aria-label={`Inspect character sheet for ${label}`}
                  className="inline-flex size-7 items-center justify-center rounded-md border border-border/80 bg-background/90 text-foreground backdrop-blur-xs transition-transform hover:bg-secondary active:scale-[0.96]"
                  onClick={(event) => {
                    event.stopPropagation()
                    handleInspect()
                  }}
                  title="Inspect full resolution"
                  type="button"
                >
                  <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            )}
          </>
        ) : isError ? (
          <GeneratingPlaceholder
            aspectClassName="aspect-video"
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
            aspectClassName="aspect-video"
            backdropImageUrl={variant?.imageUrl}
            code={imageRefTag}
            isDetailVisible={isDetailVisible}
            mode="generating"
            modelBadge="GPT Image 2.5 Sunburst"
            startedAt={startedAtRef.current}
            subtitle="Compositing Body Front · Rear · Portrait…"
            title={label}
          />
        )}
      </div>

      {/* Footer Bar */}
      <div className="flex flex-1 items-center justify-between gap-2 border-t border-border/70 px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-foreground">
            {label}
          </p>
          {isDetailVisible && (
            <p className="truncate font-mono text-[10px] text-muted-foreground">
              {isReady
                ? "16:9 Three-Panel Composite · Ready"
                : isError
                  ? "Composite failed — click Retry"
                  : "Generating 2048×1152 composite…"}
            </p>
          )}
        </div>
        <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
          #{paddedNumber}
        </span>
      </div>
    </div>
  )
})
