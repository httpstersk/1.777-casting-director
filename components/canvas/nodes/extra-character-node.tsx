"use client"

import { type NodeProps, Position } from "@xyflow/react"
import { useAtomValue } from "jotai"
import {
  type ChangeEvent,
  type DragEvent,
  memo,
  useId,
  useRef,
  useState,
} from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { WardrobeField } from "@/components/canvas/nodes/wardrobe-field"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import {
  extraCharacterSlotsAtom,
  getExtraCharacterAtom,
  getExtraCharacterCastIndexAtom,
  getSheetStateEntryAtom,
  getWardrobeAnalyzingAtom,
  isBurstRunActiveAtom,
} from "@/lib/atoms"
import type { ExtraCharacterNodeData } from "@/lib/canvas/build-graph"
import { AddIcon, DeleteIcon, RegenerateIcon, SwapIcon } from "@/lib/icons"
import {
  EXTRA_CHARACTER_LABEL_MAX_LENGTH,
  FIRST_EXTRA_CHARACTER_SLOT,
  MAX_EXTRA_CHARACTERS,
} from "@/lib/pipeline/constants"
import type { CharacterSheetStateEntry } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp"

/** Props for {@link SheetStatusLine}. */
interface SheetStatusLineProps {
  entry: CharacterSheetStateEntry | undefined
  isAnalyzingWardrobe?: boolean
  onRetry: () => void
}

/** One-line state of the character's sheet: reading wardrobe, compositing, ready, or failed with a retry. */
function SheetStatusLine({
  entry,
  isAnalyzingWardrobe = false,
  onRetry,
}: SheetStatusLineProps) {
  if (isAnalyzingWardrobe) {
    return (
      <p className="flex items-center gap-2 text-xs text-foreground">
        <Spinner size="xs" />
        <span className="text-shimmer">Reading wardrobe…</span>
      </p>
    )
  }

  if (entry?.status === "ready" && entry.sheetImageUrl) {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <span
          aria-hidden="true"
          className="size-2 rounded-full bg-foreground"
        />
        <span>Sheet ready</span>
      </p>
    )
  }

  if (entry?.status === "error") {
    return (
      <div className="flex items-center justify-between gap-2">
        <p
          className="min-w-0 truncate text-xs text-destructive"
          title={entry.error}
        >
          {entry.error ?? "Sheet failed"}
        </p>
        <Button
          aria-label="Retry character sheet"
          onClick={onRetry}
          size="icon-xs"
          title="Retry"
          variant="raised"
        >
          <RegenerateIcon aria-hidden="true" />
        </Button>
      </div>
    )
  }

  return (
    <p className="flex items-center gap-2 text-xs text-foreground">
      <Spinner size="xs" />
      <span className="text-shimmer">Compositing sheet…</span>
    </p>
  )
}

/**
 * Step 01 · Additional character node inside `group-reference`, stacked under
 * the main selfie. Shows the portrait, an editable name that is passed to the
 * burst and director prompts, and the state of its character sheet, which
 * generates straight from this photo with no casting step.
 */
export const ExtraCharacterNode = memo(function ExtraCharacterNode({
  data,
}: NodeProps) {
  const { characterId } = data as ExtraCharacterNodeData
  const {
    addExtraCharacterWardrobeImages,
    applyExtraCharacterWardrobe,
    removeExtraCharacter,
    removeExtraCharacterWardrobeImage,
    renameExtraCharacter,
    replaceExtraCharacter,
    retryCharacterSheet,
    setExtraCharacterWardrobeNotes,
  } = useCanvasActions()

  const character = useAtomValue(getExtraCharacterAtom(characterId))
  const castIndex = useAtomValue(getExtraCharacterCastIndexAtom(characterId))
  const sheetEntry = useAtomValue(
    getSheetStateEntryAtom(character?.slot ?? FIRST_EXTRA_CHARACTER_SLOT)
  )
  const isAnalyzingWardrobe = useAtomValue(
    getWardrobeAnalyzingAtom(characterId)
  )
  const isLocked = useAtomValue(isBurstRunActiveAtom)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const nameInputId = useId()

  if (!character) return null

  const displayName = character.label.trim() || "character"
  const isSheetGenerating =
    isAnalyzingWardrobe ||
    (sheetEntry?.status !== "ready" && sheetEntry?.status !== "error")

  async function handleReplace(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (file) await replaceExtraCharacter(characterId, file)
  }

  return (
    <TileNode.Root
      className="canvas-node-enter flex-row"
      isGenerating={isSheetGenerating}
    >
      <TileNode.Handle
        position={Position.Right}
        style={{ top: "50%" }}
        type="source"
      />

      <input
        accept={ACCEPTED_IMAGE_TYPES}
        aria-label={`Replace portrait for ${displayName}`}
        className="sr-only"
        disabled={isLocked}
        hidden
        onChange={handleReplace}
        ref={fileInputRef}
        tabIndex={-1}
        type="file"
      />

      <div className="relative h-full w-[102px] shrink-0 overflow-hidden">
        <ProgressiveImage
          alt={`Portrait of ${displayName}`}
          height={408}
          sizes="102px"
          src={character.imageUrl}
          width={306}
        />
        {castIndex >= 0 && (
          <div className="pointer-events-none absolute top-2.5 left-2.5">
            <TileNode.Badge variant="solid">{`@Image ${castIndex + 2}`}</TileNode.Badge>
          </div>
        )}
      </div>

      <div className="nodrag nopan flex min-w-0 flex-1 flex-col justify-center gap-2 px-2.5">
        <div className="flex items-center gap-1.5">
          <label className="sr-only" htmlFor={nameInputId}>
            Character name
          </label>
          <Input
            className="h-8 min-w-0 flex-1"
            disabled={isLocked}
            id={nameInputId}
            maxLength={EXTRA_CHARACTER_LABEL_MAX_LENGTH}
            onChange={(event) =>
              renameExtraCharacter(characterId, event.target.value)
            }
            placeholder="Name this character…"
            value={character.label}
          />
          <Button
            aria-label={`Replace portrait for ${displayName}`}
            disabled={isLocked}
            onClick={() => fileInputRef.current?.click()}
            size="icon-sm"
            title="Replace portrait"
            variant="raised"
          >
            <SwapIcon aria-hidden="true" />
          </Button>
          <Button
            aria-label={`Remove ${displayName}`}
            disabled={isLocked}
            onClick={() => void removeExtraCharacter(characterId)}
            size="icon-sm"
            title="Remove character"
            variant="raised"
          >
            <DeleteIcon aria-hidden="true" />
          </Button>
        </div>

        <WardrobeField
          ariaLabelPrefix={displayName}
          disabled={isLocked}
          images={character.wardrobeImages ?? []}
          isAnalyzing={isAnalyzingWardrobe}
          notes={character.wardrobeNotes ?? ""}
          onAddImages={(files) =>
            addExtraCharacterWardrobeImages(characterId, files)
          }
          onCommitNotes={() => void applyExtraCharacterWardrobe(characterId)}
          onNotesChange={(value) =>
            setExtraCharacterWardrobeNotes(characterId, value)
          }
          onRemoveImage={(index) =>
            removeExtraCharacterWardrobeImage(characterId, index)
          }
          placeholder="Wardrobe (optional)…"
          size="compact"
        />

        <SheetStatusLine
          entry={sheetEntry}
          isAnalyzingWardrobe={isAnalyzingWardrobe}
          onRetry={() => retryCharacterSheet(character.slot)}
        />
      </div>
    </TileNode.Root>
  )
})

/**
 * Trailing "Add character" tile inside `group-reference`. Accepts one or many
 * portraits via the file picker or drag-and-drop; each becomes its own
 * character node, which pops out below the selfie.
 */
export const ExtraCharacterAddNode = memo(function ExtraCharacterAddNode() {
  const { addExtraCharacters } = useCanvasActions()
  const characterCount = useAtomValue(extraCharacterSlotsAtom).length
  const isLocked = useAtomValue(isBurstRunActiveAtom)
  const [isDragActive, setIsDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const remainingSlots = MAX_EXTRA_CHARACTERS - characterCount

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    await addExtraCharacters(files)
  }

  async function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    setIsDragActive(false)
    if (isLocked) return
    await addExtraCharacters(Array.from(event.dataTransfer.files ?? []))
  }

  return (
    <>
      <input
        accept={ACCEPTED_IMAGE_TYPES}
        aria-label="Upload additional character portraits"
        className="sr-only"
        disabled={isLocked}
        hidden
        multiple
        onChange={handleFileChange}
        ref={fileInputRef}
        tabIndex={-1}
        type="file"
      />
      <button
        className={cn(
          "nodrag nopan studio-tile flex h-full w-full flex-row items-center justify-center gap-3 p-4 text-left focus-ring transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40",
          isDragActive && "bg-accent"
        )}
        disabled={isLocked}
        onClick={() => fileInputRef.current?.click()}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null))
            return
          setIsDragActive(false)
        }}
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragActive(true)
        }}
        onDrop={handleDrop}
        type="button"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <AddIcon aria-hidden="true" className="size-4" />
        </span>
        <span className="space-y-0.5">
          <span className="block text-xs font-medium text-foreground">
            Add character
          </span>
          <span className="block text-xs leading-5 text-muted-foreground">
            {`Skips casting and goes straight to a sheet. ${remainingSlots} of ${MAX_EXTRA_CHARACTERS} slots left.`}
          </span>
        </span>
      </button>
    </>
  )
})
