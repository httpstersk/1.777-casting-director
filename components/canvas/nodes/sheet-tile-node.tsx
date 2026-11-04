"use client"

import { UsersThree } from "@phosphor-icons/react"
import { type NodeProps, Position } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo, useRef } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { getSheetStateEntryAtom, getVariantItemAtom } from "@/lib/atoms"
import type { SheetTileNodeData } from "@/lib/canvas/build-graph"
import { formatCharacterLabel } from "@/lib/pipeline/constants"
import type { CharacterSheetStateEntry } from "@/lib/pipeline/types"
import { padTwoDigits } from "@/lib/utils"

/** Which visual state a {@link SheetTileNode} is currently in. */
type SheetTileStatus = "error" | "generating" | "ready"

/**
 * Resolves a sheet tile's visual state. "Generating" is also the catch-all
 * for `"idle"`/`"pending"`, matching the original behavior: a sheet tile has
 * no distinct idle state of its own (it only exists once a variant is
 * selected, at which point it is either ready, errored, or in flight).
 */
function resolveSheetTileStatus(
  sheetEntry: CharacterSheetStateEntry | undefined
): SheetTileStatus {
  if (sheetEntry?.status === "ready" && sheetEntry.sheetImageUrl) {
    return "ready"
  }
  if (sheetEntry?.status === "error") return "error"
  return "generating"
}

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
  const paddedNumber = padTwoDigits(variantNumber)
  const imageRefTag = `@Image ${castIndex + 2}`

  const { openLightbox, retryCharacterSheet } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const variant = useAtomValue(getVariantItemAtom(variantNumber))
  const sheetEntry = useAtomValue(getSheetStateEntryAtom(variantNumber))
  // Lazily seeded once; there is no server-tracked start time for this query,
  // only how long this tile has been mounted and showing a busy state.
  const startedAtRef = useRef<number>(Date.now())

  const status = resolveSheetTileStatus(sheetEntry)
  const label =
    sheetEntry?.label ?? variant?.label ?? formatCharacterLabel(variantNumber)

  function handleRetry() {
    startedAtRef.current = Date.now()
    retryCharacterSheet(variantNumber)
  }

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
    <TileNode.Root
      isDetailVisible={isDetailVisible}
      onDoubleClick={status === "ready" ? handleInspect : undefined}
    >
      <TileNode.Handle
        position={Position.Left}
        style={{ top: "50%" }}
        type="target"
      />

      {status === "ready" && sheetEntry?.sheetImageUrl ? (
        <>
          <TileNode.Media>
            <ProgressiveImage
              alt={`Character sheet for ${label}`}
              height={450}
              sizes="400px"
              src={sheetEntry.sheetImageUrl}
              width={800}
            />

            <div className="pointer-events-none absolute top-2.5 left-2.5">
              <TileNode.Badge className="bg-foreground text-background">
                {imageRefTag}
              </TileNode.Badge>
            </div>

            <TileNode.Actions>
              <TileNode.RegenerateAction
                label={`Regenerate character sheet for ${label}`}
                onClick={handleRetry}
              />
              <TileNode.InspectAction
                label={`Inspect character sheet for ${label}`}
                onClick={handleInspect}
              />
            </TileNode.Actions>
          </TileNode.Media>

          <TileNode.Footer>
            <TileNode.Title>{label}</TileNode.Title>
            <span className="shrink-0 font-dot text-[11px] tracking-wider text-muted-foreground tabular-nums">
              {paddedNumber}
            </span>
          </TileNode.Footer>
        </>
      ) : status === "error" ? (
        <TileNode.Placeholder
          aspectClassName="h-full"
          code={imageRefTag}
          error={sheetEntry?.error}
          isDetailVisible={isDetailVisible}
          mode="error"
          onRetry={handleRetry}
          title={label}
        />
      ) : (
        <TileNode.Placeholder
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
    </TileNode.Root>
  )
})
