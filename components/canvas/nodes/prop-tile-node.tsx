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

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import {
  burstRunAtom,
  getPropSheetAtom,
  propSheetIdsAtom,
  propSheetsAtom,
  selectedVariantNumbersAtom,
} from "@/lib/atoms"
import type { PropTileNodeData } from "@/lib/canvas/build-graph"
import { AddIcon, DeleteIcon, SwapIcon } from "@/lib/icons"
import { MAX_PROP_SHEETS } from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp"
const PROP_LABEL_MAX_LENGTH = 60

/**
 * Step 05 · Prop sheet tile node inside `group-props`.
 * Shows the uploaded prop sheet, an editable label, and an "Include in bursts" switch.
 */
export const PropTileNode = memo(function PropTileNode({ data }: NodeProps) {
  const { propId } = data as PropTileNodeData
  const {
    openLightbox,
    removePropSheet,
    renamePropSheet,
    replacePropSheet,
    togglePropSheetIncluded,
  } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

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
  const selectedCount = useAtomValue(selectedVariantNumbersAtom).length
  const isLocked = useIsBurstRunActive()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const labelInputId = useId()

  if (!prop) return null

  const displayLabel = prop.label.trim() || "Prop"
  const imageRefTag =
    prop.isIncluded && includedIndex >= 0
      ? `@Image ${selectedCount + 2 + includedIndex}`
      : null

  function handleInspect() {
    if (!prop) return
    openLightbox({
      aspectRatio: "16:9",
      caption: imageRefTag ?? "Excluded from bursts",
      src: prop.imageUrl,
      title: displayLabel,
    })
  }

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
      isDetailVisible={isDetailVisible}
      onDoubleClick={handleInspect}
    >
      <input
        accept={ACCEPTED_IMAGE_TYPES}
        aria-label={`Replace prop sheet image for ${displayLabel}`}
        className="sr-only"
        disabled={isLocked}
        onChange={handleReplace}
        ref={fileInputRef}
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

        <div className="pointer-events-none absolute top-2.5 left-2.5">
          <TileNode.Badge variant={imageRefTag ? "solid" : "quiet"}>
            {imageRefTag ?? "Excluded"}
          </TileNode.Badge>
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
          <TileNode.InspectAction
            label={`Inspect prop sheet for ${displayLabel}`}
            onClick={handleInspect}
          />
        </TileNode.Actions>
      </TileNode.Media>

      <div className="nodrag nopan flex flex-1 flex-col justify-center gap-2 px-3.5 py-2.5">
        <label className="sr-only" htmlFor={labelInputId}>
          Prop name
        </label>
        <Input
          className="h-8"
          disabled={isLocked}
          id={labelInputId}
          maxLength={PROP_LABEL_MAX_LENGTH}
          onChange={(event) => renamePropSheet(propId, event.target.value)}
          onDoubleClick={(event) => event.stopPropagation()}
          placeholder="Name this prop…"
          value={prop.label}
        />
        <label className="flex items-center justify-between gap-2 text-2xs font-medium text-muted-foreground">
          <span>Include in bursts</span>
          <Switch
            aria-label={`Include ${displayLabel} in bursts`}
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
 * Trailing "Add props" tile inside `group-props`. Accepts one or many images
 * via the file picker or drag-and-drop; each image becomes its own prop node.
 */
export const PropAddNode = memo(function PropAddNode() {
  const { addPropSheets } = useCanvasActions()
  const propCount = useAtomValue(propSheetIdsAtom).length
  const isLocked = useIsBurstRunActive()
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
        multiple
        onChange={handleFileChange}
        ref={fileInputRef}
        type="file"
      />
      <button
        className={cn(
          "nodrag nopan studio-tile flex h-full w-full items-center justify-center gap-3.5 p-5 text-center transition-colors hover:bg-accent focus-ring disabled:cursor-not-allowed disabled:opacity-40",
          isEmpty ? "flex-col" : "flex-row text-left",
          isDragActive && "bg-accent"
        )}
        disabled={isLocked}
        onClick={() => fileInputRef.current?.click()}
        onDragLeave={() => setIsDragActive(false)}
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragActive(true)
        }}
        onDrop={handleDrop}
        type="button"
      >
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground",
            isEmpty ? "size-14" : "size-10"
          )}
        >
          <AddIcon
            aria-hidden="true"
            className={isEmpty ? "size-5" : "size-4"}
          />
        </span>
        <span className="space-y-0.5">
          <span className="block text-sm font-semibold tracking-tight text-foreground">
            {isEmpty ? "Add prop sheets" : "Add more props"}
          </span>
          <span className="block text-2xs leading-relaxed text-muted-foreground">
            {isEmpty
              ? `Drop one or more images, or click to browse. Optional, up to ${MAX_PROP_SHEETS}.`
              : `${remainingSlots} of ${MAX_PROP_SHEETS} slots left`}
          </span>
        </span>
      </button>
    </>
  )
})

function useIsBurstRunActive(): boolean {
  const burstRun = useAtomValue(burstRunAtom)
  return (
    burstRun?.status === "waiting" ||
    burstRun?.status === "directing" ||
    burstRun?.status === "generating"
  )
}
