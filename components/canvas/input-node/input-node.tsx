"use client"

import {
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type DragEvent,
  type ReactNode,
  type RefObject,
  useState,
} from "react"

import { cn } from "@/lib/utils"

/** Props for {@link InputNodeDropzone}. */
export interface InputNodeDropzoneProps {
  /** Forwarded to the hidden `<input type="file">`'s `accept`. */
  accept: string
  /** Accessible label for the hidden `<input type="file">`. */
  ariaLabel: string
  children: ReactNode
  /** Aspect-ratio utility class, e.g. `"aspect-[3/4]"` or `"aspect-video"`. */
  className?: string
  disabled?: boolean
  fileInputRef: RefObject<HTMLInputElement | null>
  /** When true, the file picker and drop handler accept multiple image files. */
  multiple?: boolean
  /** Single-file callback (used by single-image nodes like SceneInputNode). */
  onFileSelected?: (file: File) => Promise<void> | void
  /** Multi-file callback (used when `multiple` is enabled). */
  onFilesSelected?: (files: File[]) => Promise<void> | void
  /** Inline style for the frame, e.g. a grid-snapped `flexBasis`. */
  style?: CSSProperties
}

/**
 * Drag-and-drop + click-to-browse image dropzone. Owns the hidden file input
 * and drag event wiring so each input node no longer repeats its own
 * `handleFileChange`/`handleDrop`/`handleDragOver` trio.
 */
function InputNodeDropzone({
  accept,
  ariaLabel,
  children,
  className,
  disabled,
  fileInputRef,
  multiple = false,
  onFileSelected,
  onFilesSelected,
  style,
}: InputNodeDropzoneProps) {
  const [isDragActive, setIsDragActive] = useState(false)

  function dispatchFiles(files: File[]) {
    if (files.length === 0) return
    if (onFilesSelected) {
      void onFilesSelected(files)
      return
    }
    const first = files[0]
    if (first && onFileSelected) {
      void onFileSelected(first)
    }
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    dispatchFiles(files)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (disabled) return
    event.preventDefault()
    setIsDragActive(true)
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setIsDragActive(false)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsDragActive(false)
    if (disabled) return
    const imageFiles = Array.from(event.dataTransfer.files ?? []).filter(
      (file) => file.type.startsWith("image/")
    )
    dispatchFiles(multiple ? imageFiles : imageFiles.slice(0, 1))
  }

  return (
    <div
      className={cn(
        "studio-tile group relative w-full overflow-hidden",
        isDragActive && "ring-2 ring-inset ring-ring",
        className
      )}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      style={style}
    >
      <input
        accept={accept}
        aria-label={ariaLabel}
        className="sr-only"
        disabled={disabled}
        hidden
        multiple={multiple}
        onChange={handleChange}
        ref={fileInputRef}
        tabIndex={-1}
        type="file"
      />
      {children}
    </div>
  )
}

/** Props for {@link InputNodeDropzoneEmpty}. */
export interface InputNodeDropzoneEmptyProps {
  disabled?: boolean
  /** Secondary hint line; defaults to `"or click to browse"`. */
  hint?: string
  icon: ReactNode
  onClick: () => void
  title: string
}

/** Empty-state affordance shown inside a {@link InputNodeDropzone} before any image is uploaded. */
function InputNodeDropzoneEmpty({
  disabled,
  hint = "or click to browse",
  icon,
  onClick,
  title,
}: InputNodeDropzoneEmptyProps) {
  return (
    <button
      className="flex h-full w-full flex-col items-center justify-center gap-3 bg-secondary p-4 text-center focus-ring transition-colors hover:bg-accent focus-visible:-outline-offset-4 motion-reduce:transition-none"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
        {icon}
      </div>
      <div className="space-y-1">
        <p className="text-xs font-medium text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
    </button>
  )
}

/** Props for {@link InputNodeError}. */
export interface InputNodeErrorProps {
  children: ReactNode
}

/** Inline error banner shown below a run's controls. */
function InputNodeError({ children }: InputNodeErrorProps) {
  return (
    <p
      className="line-clamp-2 rounded-field bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
      role="alert"
    >
      {children}
    </p>
  )
}

/** Props for {@link InputNodeMediaActions}. */
export interface InputNodeMediaActionsProps {
  children: ReactNode
}

/** Bottom-right action tray overlaid on an uploaded preview image. */
function InputNodeMediaActions({ children }: InputNodeMediaActionsProps) {
  return (
    <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
      {children}
    </div>
  )
}

/** Props for {@link InputNodeRoot}. */
export type InputNodeRootProps = ComponentPropsWithoutRef<"form">

/** Outer `<form>` shared by every canvas input node. */
function InputNodeRoot({ className, ...props }: InputNodeRootProps) {
  return (
    <form
      className={cn(
        "nodrag nopan flex h-full w-full flex-col gap-2.5",
        className
      )}
      {...props}
    />
  )
}

/**
 * Compound component for canvas input nodes (the selfie and scene-still
 * upload steps, which share about 80% of their markup). Parts compose
 * instead of each node re-declaring the same dropzone, preview overlay, and
 * submit button shell.
 *
 * @example
 * ```tsx
 * <InputNode.Root onSubmit={handleSubmit}>
 *   <InputNode.Dropzone
 *     accept="image/jpeg,image/png,image/webp"
 *     ariaLabel="Upload reference selfie photo"
 *     className="aspect-[3/4]"
 *     fileInputRef={fileInputRef}
 *     onFileSelected={handleSceneStillUpload}
 *   >
 *     {selfieImage ? (
 *       <>
 *         <ProgressiveImage src={selfieImage} ... />
 *         <InputNode.MediaActions>
 *           <StepAction size="compact" variant="raised" icon={<SwapIcon />} onClick={() => fileInputRef.current?.click()}>Replace</StepAction>
 *         </InputNode.MediaActions>
 *       </>
 *     ) : (
 *       <InputNode.DropzoneEmpty icon={<UploadSimple />} onClick={() => fileInputRef.current?.click()} title="Drop reference portrait" />
 *     )}
 *   </InputNode.Dropzone>
 *   {error && <InputNode.Error>{error}</InputNode.Error>}
 *   <StepAction disabled={!selfieImage} icon={<ProceedIcon />} type="submit">Generate cast</StepAction>
 * </InputNode.Root>
 * ```
 */
export const InputNode = {
  Dropzone: InputNodeDropzone,
  DropzoneEmpty: InputNodeDropzoneEmpty,
  Error: InputNodeError,
  MediaActions: InputNodeMediaActions,
  Root: InputNodeRoot,
} as const
