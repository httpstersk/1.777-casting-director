"use client"

import type { NodeProps } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import {
  type ChangeEvent,
  type DragEvent,
  memo,
  useId,
  useMemo,
  useRef,
  useState,
} from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import {
  castVariantNumbersAtom,
  getPropSheetAtom,
  isBurstRunActiveAtom,
  isCastingRunActiveAtom,
  propSheetIdsAtom,
  propSheetsAtom,
} from "@/lib/atoms"
import type { PropTileNodeData } from "@/lib/canvas/build-graph"
import { AddIcon, DeleteIcon, SwapIcon } from "@/lib/icons"
import { MAX_PROP_SHEETS } from "@/lib/pipeline/constants"
import { cn, padTwoDigits } from "@/lib/utils"

const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp"
const PROP_LABEL_MAX_LENGTH = 60

/**
 * Step 02 · Prop sheet tile node inside `group-props`.
 * Shows the uploaded prop reference, an editable label, and an "Include" switch
 * controlling whether the prop is integrated into Casting, Sheets, Previz, and Bursts.
 */
export const PropTileNode = memo(function PropTileNode({ data }: NodeProps) {
  const { propId } = data as PropTileNodeData
  const {
    removePropSheet,
    renamePropSheet,
    replacePropSheet,
    togglePropSheetIncluded,
  } = useCanvasActions()

  const prop = useAtomValue(getPropSheetAtom(propId))
  const includedIndexAtom = useMemo(
    () =>
      selectAtom(propSheetsAtom, (sheets) =>
        sheets
          .filter((sheet) => sheet.isIncluded)
          .findIndex((sheet) => sheet.id === propId)
      ),
    [propId]
  )
  const includedIndex = useAtomValue(includedIndexAtom)
  const castCount = useAtomValue(castVariantNumbersAtom).length
  const isLocked = useIsPropEditLocked()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const labelInputId = useId()

  if (!prop) return null

  const displayLabel = prop.label.trim() || "Prop"
  const propSlotBadge =
    prop.isIncluded && includedIndex >= 0
      ? `Prop ${padTwoDigits(includedIndex + 1)}`
      : null
  const burstImageRefTag =
    prop.isIncluded && includedIndex >= 0 && castCount > 0
      ? `@Image ${castCount + 2 + includedIndex}`
      : null

  async function handleReplace(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (file) await replacePropSheet(propId, file)
  }

  return (
    <TileNode.Root
      className={cn(
        "transition-opacity duration-150",
        !prop.isIncluded && "opacity-60"
      )}
    >
      <input
        accept={ACCEPTED_IMAGE_TYPES}
        aria-label={`Replace prop sheet image for ${displayLabel}`}
        className="sr-only"
        disabled={isLocked}
        hidden
        onChange={handleReplace}
        ref={fileInputRef}
        tabIndex={-1}
        type="file"
      />

      <TileNode.Media>
        <ProgressiveImage
          alt={`Prop sheet for ${displayLabel}`}
          height={450}
          sizes="400px"
          src={prop.imageUrl}
          width={800}
        />

        <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1">
          <TileNode.Badge variant={propSlotBadge ? "solid" : "quiet"}>
            {propSlotBadge ?? "Excluded"}
          </TileNode.Badge>
          {burstImageRefTag && (
            <TileNode.Badge variant="quiet">{burstImageRefTag}</TileNode.Badge>
          )}
        </div>

        <TileNode.Actions>
          <TileNode.ActionButton
            aria-label={`Remove prop ${displayLabel}`}
            disabled={isLocked}
            onClick={() => removePropSheet(propId)}
            title="Remove prop"
          >
            <DeleteIcon aria-hidden="true" />
          </TileNode.ActionButton>
          <TileNode.ActionButton
            aria-label={`Replace image for prop ${displayLabel}`}
            disabled={isLocked}
            onClick={() => fileInputRef.current?.click()}
            title="Replace image"
          >
            <SwapIcon aria-hidden="true" />
          </TileNode.ActionButton>
        </TileNode.Actions>
      </TileNode.Media>

      {/* Same fixed 56px caption bar as `TileNode.Footer`, holding the name + include controls. */}
      <div className="nodrag nopan flex h-14 shrink-0 items-center gap-2.5 px-2.5">
        <label className="sr-only" htmlFor={labelInputId}>
          Prop name
        </label>
        <Input
          className="h-8 min-w-0 flex-1"
          disabled={isLocked}
          id={labelInputId}
          maxLength={PROP_LABEL_MAX_LENGTH}
          onChange={(event) => renamePropSheet(propId, event.target.value)}
          placeholder="Name this prop…"
          value={prop.label}
        />
        <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          <span>Include</span>
          <Switch
            aria-label={`Include ${displayLabel} in casting, sheets, and bursts`}
            checked={prop.isIncluded}
            disabled={isLocked}
            onCheckedChange={() => togglePropSheetIncluded(propId)}
          />
        </label>
      </div>
    </TileNode.Root>
  )
})

/**
 * Trailing "Add props" slot inside `group-props`. Accepts one or many images
 * via the file picker or drag-and-drop; each image becomes its own prop node.
 * Renders as a {@link TileNode.Slot} so it matches the prop tiles above it.
 */
export const PropAddNode = memo(function PropAddNode() {
  const { addPropSheets } = useCanvasActions()
  const propCount = useAtomValue(propSheetIdsAtom).length
  const isLocked = useIsPropEditLocked()
  const [isDragActive, setIsDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const remainingSlots = MAX_PROP_SHEETS - propCount
  const isEmpty = propCount === 0

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    await addPropSheets(files)
  }

  async function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    setIsDragActive(false)
    if (isLocked) return
    await addPropSheets(Array.from(event.dataTransfer.files ?? []))
  }

  return (
    <>
      <input
        accept={ACCEPTED_IMAGE_TYPES}
        aria-label="Upload prop sheet images"
        className="sr-only"
        disabled={isLocked}
        hidden
        multiple
        onChange={handleFileChange}
        ref={fileInputRef}
        tabIndex={-1}
        type="file"
      />
      <TileNode.Slot
        buttonProps={{
          disabled: isLocked,
          onClick: () => fileInputRef.current?.click(),
          onDragLeave: (event) => {
            if (
              event.currentTarget.contains(event.relatedTarget as Node | null)
            )
              return
            setIsDragActive(false)
          },
          onDragOver: (event) => {
            event.preventDefault()
            setIsDragActive(true)
          },
          onDrop: handleDrop,
        }}
        icon={<AddIcon aria-hidden="true" className="size-5" />}
        isActive={isDragActive}
        subtitle={
          isEmpty
            ? `Optional · logos, jewelry, signature objects · up to ${MAX_PROP_SHEETS}`
            : `${remainingSlots} of ${MAX_PROP_SHEETS} slots left`
        }
        title={isEmpty ? "Add character props" : "Add more props"}
      />
    </>
  )
})

function useIsPropEditLocked(): boolean {
  const isCastingActive = useAtomValue(isCastingRunActiveAtom)
  const isBurstActive = useAtomValue(isBurstRunActiveAtom)
  return isCastingActive || isBurstActive
}
