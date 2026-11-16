"use client"

import { type NodeProps, Position } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo, useState } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { SheetVoiceControl } from "@/components/canvas/nodes/sheet-voice-control"
import { TileNode } from "@/components/canvas/tile/tile-node"
import {
  getCharacterVoiceAtom,
  getExtraCharacterBySlotAtom,
  getSheetStateEntryAtom,
  getVariantItemAtom,
} from "@/lib/atoms"
import type { SheetTileNodeData } from "@/lib/canvas/build-graph"
import { CastIcon } from "@/lib/icons"
import {
  FIRST_EXTRA_CHARACTER_SLOT,
  formatCharacterLabel,
  resolveCharacterLabel,
} from "@/lib/pipeline/constants"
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
 * Empty slot rendered inside `Sheets` when no cast members have been selected
 * yet in Casting. Shares the sheet tile's media frame and caption bar.
 */
export const SheetsEmptyNode = memo(function SheetsEmptyNode() {
  const isDetailVisible = useCanvasDetailVisible()

  return (
    <TileNode.Slot
      icon={<CastIcon aria-hidden="true" className="size-5" />}
      isDetailVisible={isDetailVisible}
      subtitle="Pick portraits in Casting to generate turnarounds."
      title="Select your cast"
    />
  )
})

/**
 * Step 03 · 16:9 Three-Panel Body Composite character sheet tile node inside `group-sheets`.
 */
export const SheetTileNode = memo(function SheetTileNode({ data }: NodeProps) {
  const { castIndex, variantNumber } = data as SheetTileNodeData
  const paddedNumber = padTwoDigits(variantNumber)
  const imageRefTag = `@Image ${castIndex + 2}`

  const { retryCharacterSheet } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const variant = useAtomValue(getVariantItemAtom(variantNumber))
  const extraCharacter = useAtomValue(
    getExtraCharacterBySlotAtom(variantNumber)
  )
  const sheetEntry = useAtomValue(getSheetStateEntryAtom(variantNumber))
  const hasVoice = Boolean(useAtomValue(getCharacterVoiceAtom(variantNumber)))
  // Lazily seeded once; there is no server-tracked start time for this query,
  // only how long this tile has been mounted and showing a busy state.
  const [startedAt, setStartedAt] = useState(() => Date.now())

  const status = resolveSheetTileStatus(sheetEntry)
  const isExtra = variantNumber >= FIRST_EXTRA_CHARACTER_SLOT
  const label = extraCharacter
    ? resolveCharacterLabel(variantNumber, extraCharacter.label)
    : (sheetEntry?.label ??
      variant?.label ??
      formatCharacterLabel(variantNumber))

  function handleRetry() {
    setStartedAt(Date.now())
    retryCharacterSheet(variantNumber)
  }

  return (
    <TileNode.Root
      className={isExtra ? "canvas-node-enter" : undefined}
      isDetailVisible={isDetailVisible}
      isGenerating={status === "generating"}
      shimmerDelayMs={castIndex * -360}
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

            <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1">
              <TileNode.Badge variant="solid">{imageRefTag}</TileNode.Badge>
              {hasVoice && (
                <TileNode.Badge variant="solid">Voice</TileNode.Badge>
              )}
            </div>

            <TileNode.Actions>
              <TileNode.RegenerateAction
                label={`Regenerate character sheet for ${label}`}
                onClick={handleRetry}
              />
            </TileNode.Actions>
          </TileNode.Media>

          <TileNode.Footer>
            <TileNode.Title>{label}</TileNode.Title>
            <SheetVoiceControl label={label} variantNumber={variantNumber} />
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {isExtra ? "Extra" : paddedNumber}
            </span>
          </TileNode.Footer>
        </>
      ) : status === "error" ? (
        <TileNode.Placeholder
          code={imageRefTag}
          error={sheetEntry?.error}
          mode="error"
          onRetry={handleRetry}
          title={label}
        />
      ) : (
        <TileNode.Placeholder
          backdropImageUrl={variant?.imageUrl ?? extraCharacter?.imageUrl}
          code={imageRefTag}
          mode="generating"
          startedAt={startedAt}
          subtitle="Compositing turnaround…"
          title={label}
        />
      )}
    </TileNode.Root>
  )
})
