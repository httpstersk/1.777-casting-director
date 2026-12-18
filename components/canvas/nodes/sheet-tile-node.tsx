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

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { SheetVoiceControl } from "@/components/canvas/nodes/sheet-voice-control"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { Input } from "@/components/ui/input"
import {
  castVariantNumbersAtom,
  getCharacterVoiceAtom,
  getExtraCharacterBySlotAtom,
  getSheetStateEntryAtom,
  getUploadedCharacterSheetBySlotAtom,
  getVariantItemAtom,
  isBurstRunActiveAtom,
  uploadedCharacterSheetSlotsAtom,
} from "@/lib/atoms"
import type { SheetTileNodeData } from "@/lib/canvas/build-graph"
import { AddIcon, DeleteIcon, SwapIcon, UploadIcon } from "@/lib/icons"
import {
  CHARACTER_SHEET_HEIGHT,
  CHARACTER_SHEET_WIDTH,
  EXTRA_CHARACTER_LABEL_MAX_LENGTH,
  FIRST_EXTRA_CHARACTER_SLOT,
  FIRST_UPLOADED_SHEET_SLOT,
  formatCharacterLabel,
  MAX_UPLOADED_SHEETS,
  resolveCharacterLabel,
} from "@/lib/pipeline/constants"
import type { CharacterSheetStateEntry } from "@/lib/pipeline/types"
import { padTwoDigits } from "@/lib/utils"

const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp"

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
 * Interactive upload slot inside `03 · Sheets`. Serves as both the empty-state
 * entry point (allowing users to skip Reference & Casting completely and drop
 * their own character sheet) and the trailing "Upload another sheet" tile below
 * existing sheets until {@link MAX_UPLOADED_SHEETS} is reached.
 */
export const SheetUploadNode = memo(function SheetUploadNode() {
  const { addUploadedCharacterSheets } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()
  const castCount = useAtomValue(castVariantNumbersAtom).length
  const uploadedCount = useAtomValue(uploadedCharacterSheetSlotsAtom).length
  const isLocked = useAtomValue(isBurstRunActiveAtom)

  const [isDragActive, setIsDragActive] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const remainingSlots = MAX_UPLOADED_SHEETS - uploadedCount
  const isEmptyCast = castCount === 0

  async function handleFiles(files: File[]) {
    if (files.length === 0) return
    const error = await addUploadedCharacterSheets(files)
    setUploadError(error)
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    await handleFiles(files)
  }

  async function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    setIsDragActive(false)
    if (isLocked) return
    await handleFiles(Array.from(event.dataTransfer.files ?? []))
  }

  return (
    <div className="relative h-full w-full">
      <input
        accept={ACCEPTED_IMAGE_TYPES}
        aria-label="Upload character sheet images"
        className="sr-only"
        disabled={isLocked}
        multiple
        onChange={handleFileChange}
        ref={fileInputRef}
        type="file"
      />
      <TileNode.Slot
        buttonProps={{
          disabled: isLocked,
          onClick: () => fileInputRef.current?.click(),
          onDragLeave: () => setIsDragActive(false),
          onDragOver: (event) => {
            event.preventDefault()
            setIsDragActive(true)
          },
          onDrop: handleDrop,
        }}
        icon={
          isEmptyCast ? (
            <UploadIcon aria-hidden="true" className="size-5" />
          ) : (
            <AddIcon aria-hidden="true" className="size-5" />
          )
        }
        isActive={isDragActive}
        isDetailVisible={isDetailVisible}
        subtitle={
          isEmptyCast
            ? "Drop 16:9 sheet(s) to skip casting, or cast in Step 03"
            : `${remainingSlots} of ${MAX_UPLOADED_SHEETS} upload slots left`
        }
        title={
          isEmptyCast || uploadedCount === 0
            ? "Upload character sheet"
            : "Upload another sheet"
        }
      />
      {uploadError && (
        <p
          className="pointer-events-none absolute inset-x-4 top-4 truncate rounded-full bg-destructive/15 px-3 py-1 text-center text-xs font-medium text-destructive"
          role="alert"
          title={uploadError}
        >
          {uploadError}
        </p>
      )}
    </div>
  )
})

/**
 * Step 03 · 16:9 Three-Panel Body Composite character sheet tile node inside `group-sheets`.
 * Renders AI-generated sheets (from Casting or Extra Characters) as well as
 * user-uploaded character sheets (with rename, replace, remove, and voice controls).
 */
export const SheetTileNode = memo(function SheetTileNode({ data }: NodeProps) {
  const { castIndex, variantNumber } = data as SheetTileNodeData
  const paddedNumber = padTwoDigits(variantNumber)
  const imageRefTag = `@Image ${castIndex + 2}`

  const {
    removeUploadedCharacterSheet,
    renameUploadedCharacterSheet,
    replaceUploadedCharacterSheet,
    retryCharacterSheet,
  } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()

  const variant = useAtomValue(getVariantItemAtom(variantNumber))
  const extraCharacter = useAtomValue(
    getExtraCharacterBySlotAtom(variantNumber)
  )
  const uploadedSheet = useAtomValue(
    getUploadedCharacterSheetBySlotAtom(variantNumber)
  )
  const sheetEntry = useAtomValue(getSheetStateEntryAtom(variantNumber))
  const hasVoice = Boolean(useAtomValue(getCharacterVoiceAtom(variantNumber)))
  const isLocked = useAtomValue(isBurstRunActiveAtom)
  // Lazily seeded once; there is no server-tracked start time for this query,
  // only how long this tile has been mounted and showing a busy state.
  const [startedAt, setStartedAt] = useState(() => Date.now())
  const [replaceError, setReplaceError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const labelInputId = useId()

  const isUploaded = variantNumber >= FIRST_UPLOADED_SHEET_SLOT
  const isExtra =
    variantNumber >= FIRST_EXTRA_CHARACTER_SLOT && !isUploaded

  if (isUploaded) {
    if (!uploadedSheet) return null

    const displayLabel = resolveCharacterLabel(
      variantNumber,
      uploadedSheet.label
    )

    async function handleReplace(event: ChangeEvent<HTMLInputElement>) {
      const file = event.target.files?.[0]
      event.target.value = ""
      if (!file) return
      const error = await replaceUploadedCharacterSheet(variantNumber, file)
      setReplaceError(error)
    }

    return (
      <TileNode.Root
        className="canvas-node-enter"
        isDetailVisible={isDetailVisible}
      >
        <TileNode.Handle
          position={Position.Right}
          style={{ top: "50%" }}
          type="source"
        />
        <input
          accept={ACCEPTED_IMAGE_TYPES}
          aria-label={`Replace character sheet image for ${displayLabel}`}
          className="sr-only"
          disabled={isLocked}
          onChange={handleReplace}
          ref={fileInputRef}
          type="file"
        />

        <TileNode.Media>
          <ProgressiveImage
            alt={`Character sheet for ${displayLabel}`}
            height={CHARACTER_SHEET_HEIGHT}
            src={uploadedSheet.sheetImageUrl}
            unoptimized
            width={CHARACTER_SHEET_WIDTH}
          />

          <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1">
            <TileNode.Badge variant="solid">{imageRefTag}</TileNode.Badge>
            {hasVoice && <TileNode.Badge variant="solid">Voice</TileNode.Badge>}
          </div>

          <TileNode.Actions>
            <TileNode.ActionButton
              aria-label={`Remove character sheet ${displayLabel}`}
              disabled={isLocked}
              onClick={() => removeUploadedCharacterSheet(variantNumber)}
              title="Remove sheet"
            >
              <DeleteIcon aria-hidden="true" />
            </TileNode.ActionButton>
            <TileNode.ActionButton
              aria-label={`Replace image for character sheet ${displayLabel}`}
              disabled={isLocked}
              onClick={() => fileInputRef.current?.click()}
              title="Replace image"
            >
              <SwapIcon aria-hidden="true" />
            </TileNode.ActionButton>
          </TileNode.Actions>

          {replaceError && (
            <p
              className="pointer-events-none absolute inset-x-3 bottom-2.5 truncate rounded-full bg-destructive/15 px-3 py-1 text-center text-xs font-medium text-destructive"
              role="alert"
              title={replaceError}
            >
              {replaceError}
            </p>
          )}
        </TileNode.Media>

        <div className="nodrag nopan flex h-14 shrink-0 items-center gap-2 px-2.5">
          <label className="sr-only" htmlFor={labelInputId}>
            Character name
          </label>
          <Input
            className="h-8 min-w-0 flex-1"
            disabled={isLocked}
            id={labelInputId}
            maxLength={EXTRA_CHARACTER_LABEL_MAX_LENGTH}
            onChange={(event) =>
              renameUploadedCharacterSheet(variantNumber, event.target.value)
            }
            placeholder={formatCharacterLabel(variantNumber)}
            value={uploadedSheet.label}
          />
          <SheetVoiceControl
            label={displayLabel}
            variantNumber={variantNumber}
          />
        </div>
      </TileNode.Root>
    )
  }

  const status = resolveSheetTileStatus(sheetEntry)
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
      <TileNode.Handle
        position={Position.Right}
        style={{ top: "50%" }}
        type="source"
      />

      {status === "ready" && sheetEntry?.sheetImageUrl ? (
        <>
          <TileNode.Media>
            <ProgressiveImage
              alt={`Character sheet for ${label}`}
              height={CHARACTER_SHEET_HEIGHT}
              src={sheetEntry.sheetImageUrl}
              unoptimized
              width={CHARACTER_SHEET_WIDTH}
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
          backdropImageUrl={
            sheetEntry?.sheetImageUrl ??
            variant?.imageUrl ??
            extraCharacter?.imageUrl
          }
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
