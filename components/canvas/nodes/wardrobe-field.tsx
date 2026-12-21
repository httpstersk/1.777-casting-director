"use client"

import {
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  memo,
  useId,
  useRef,
  useState,
} from "react"

import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { Spinner } from "@/components/ui/spinner"
import { CloseIcon, WardrobeIcon } from "@/lib/icons"
import {
  MAX_WARDROBE_IMAGES,
  WARDROBE_NOTES_MAX_LENGTH,
} from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp"

/** Props for {@link WardrobeField}. */
export interface WardrobeFieldProps {
  /** Prefix used in accessible labels (e.g. `"Main character"` or `"Alex"`). */
  ariaLabelPrefix: string
  /** Disables photo uploads, removals, and text edits while a run is active. */
  disabled?: boolean
  /** Uploaded wardrobe reference image URLs or data URIs (up to {@link MAX_WARDROBE_IMAGES}). */
  images: readonly string[]
  /** True while vision is reading uploaded wardrobe photo(s) to prefill the input. */
  isAnalyzing?: boolean
  /** Current wardrobe text note. */
  notes: string
  /** Called with newly selected or dropped image files. */
  onAddImages: (files: readonly File[]) => Promise<void> | void
  /**
   * Optional callback invoked on blur or Enter when the trimmed text note
   * changed since focus (used by additional characters to regenerate their
   * sheet once editing finishes).
   */
  onCommitNotes?: () => void
  /** Called whenever the user types in the wardrobe text input. */
  onNotesChange: (value: string) => void
  /** Called when the user removes the wardrobe thumbnail at `index`. */
  onRemoveImage: (index: number) => Promise<void> | void
  /** Placeholder text for the wardrobe notes input. */
  placeholder?: string
  /** `"default"` matches `SelfieInputNode` (`h-9`); `"compact"` matches `ExtraCharacterNode` (`h-8`). */
  size?: "compact" | "default"
}

/**
 * Unified single-pill wardrobe control shared by `SelfieInputNode` and
 * `ExtraCharacterNode`: flush-left text input paired with concentrically docked
 * garment reference thumbnails (up to 3) and a drag-and-drop / click-to-browse
 * upload button inside the same `bg-raised` pill surface.
 */
export const WardrobeField = memo(function WardrobeField({
  ariaLabelPrefix,
  disabled = false,
  images,
  isAnalyzing = false,
  notes,
  onAddImages,
  onCommitNotes,
  onNotesChange,
  onRemoveImage,
  placeholder = "Wardrobe photo or notes (optional)…",
  size = "default",
}: WardrobeFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const valueOnFocusRef = useRef<string>(notes)
  const [isDragActive, setIsDragActive] = useState(false)
  const inputId = useId()

  const isCompact = size === "compact"
  const remaining = MAX_WARDROBE_IMAGES - images.length
  const pillHeightClass = isCompact ? "h-8" : "h-9"
  const discSizeClass = isCompact ? "size-6" : "size-7"

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    if (files.length > 0) await onAddImages(files)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (disabled || remaining <= 0) return
    event.preventDefault()
    setIsDragActive(true)
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsDragActive(false)
    if (disabled || remaining <= 0) return
    const files = Array.from(event.dataTransfer.files ?? []).filter((file) =>
      file.type.startsWith("image/")
    )
    if (files.length > 0) await onAddImages(files)
  }

  function commitIfChanged() {
    if (!onCommitNotes) return
    if (notes.trim() !== valueOnFocusRef.current.trim()) {
      valueOnFocusRef.current = notes
      onCommitNotes()
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || !onCommitNotes) return
    event.preventDefault()
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      return
    }
    commitIfChanged()
    event.currentTarget.blur()
  }

  return (
    <div
      className={cn(
        "relative flex w-full min-w-0 items-center gap-1.5 rounded-full bg-raised p-1 pl-3.5 transition-colors has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring",
        pillHeightClass,
        isDragActive && "bg-accent",
        isAnalyzing && "generating-border [--border-beam-width:1px]",
        disabled && "opacity-40"
      )}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null))
          return
        setIsDragActive(false)
      }}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <input
        accept={ACCEPTED_IMAGE_TYPES}
        aria-label={`Upload wardrobe reference photos for ${ariaLabelPrefix}`}
        className="sr-only"
        disabled={disabled || remaining <= 0}
        hidden
        multiple
        onChange={handleFileChange}
        ref={fileInputRef}
        tabIndex={-1}
        type="file"
      />

      <label className="sr-only" htmlFor={inputId}>
        {`${ariaLabelPrefix} wardrobe notes (optional)`}
      </label>
      <input
        aria-busy={isAnalyzing || undefined}
        className="nowheel h-full min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground disabled:pointer-events-none"
        disabled={disabled}
        id={inputId}
        maxLength={WARDROBE_NOTES_MAX_LENGTH}
        onBlur={commitIfChanged}
        onChange={(event) => onNotesChange(event.target.value)}
        onFocus={() => {
          valueOnFocusRef.current = notes
        }}
        onKeyDown={handleKeyDown}
        placeholder={isAnalyzing ? "Reading wardrobe…" : placeholder}
        type="text"
        value={notes}
      />

      <div className="flex shrink-0 items-center gap-1">
        {isAnalyzing && (
          <span
            aria-label="Reading wardrobe"
            className="flex items-center px-1 text-muted-foreground"
            role="status"
          >
            <Spinner size="xs" />
          </span>
        )}

        {images.map((imageUrl, index) => (
          <div
            className={cn(
              "group/thumb relative shrink-0 overflow-hidden rounded-full bg-secondary",
              discSizeClass
            )}
            key={`${imageUrl.slice(0, 64)}-${imageUrl.length}-${index}`}
          >
            <ProgressiveImage
              alt={`${ariaLabelPrefix} wardrobe reference ${index + 1}`}
              height={112}
              sizes="28px"
              src={imageUrl}
              width={112}
            />
            <button
              aria-label={`Remove wardrobe reference ${index + 1} for ${ariaLabelPrefix}`}
              className="absolute inset-0 flex items-center justify-center rounded-full bg-scrim/60 text-white opacity-0 transition-opacity group-hover/thumb:opacity-100 focus-visible:opacity-100 focus-ring pointer-coarse:opacity-100 disabled:pointer-events-none"
              disabled={disabled}
              onClick={() => void onRemoveImage(index)}
              title="Remove wardrobe photo"
              type="button"
            >
              <CloseIcon aria-hidden="true" className="size-3" />
            </button>
          </div>
        ))}

        {remaining > 0 && (
          <button
            aria-label={`Add wardrobe photo for ${ariaLabelPrefix} (${remaining} of ${MAX_WARDROBE_IMAGES} left)`}
            className={cn(
              "inline-flex shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-[background-color,color,scale] duration-150 hover:bg-accent hover:text-foreground focus-ring active:scale-97 disabled:pointer-events-none",
              discSizeClass
            )}
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            title={`Add wardrobe photo (${remaining} of ${MAX_WARDROBE_IMAGES} left)`}
            type="button"
          >
            <WardrobeIcon aria-hidden="true" className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  )
})
