"use client"

import { ArrowsOutSimple } from "@phosphor-icons/react"
import {
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type DragEvent,
  type ReactNode,
  type RefObject,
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
  onFileSelected: (file: File) => Promise<void> | void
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
  onFileSelected,
}: InputNodeDropzoneProps) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) void onFileSelected(file)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (disabled) return
    const file = event.dataTransfer.files?.[0]
    if (file && file.type.startsWith("image/")) {
      void onFileSelected(file)
    }
  }

  return (
    <div
      className={cn(
        "studio-tile group relative w-full overflow-hidden",
        className
      )}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <input
        accept={accept}
        aria-label={ariaLabel}
        className="sr-only"
        disabled={disabled}
        onChange={handleChange}
        ref={fileInputRef}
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
      className="flex h-full w-full flex-col items-center justify-center gap-3.5 bg-secondary p-6 text-center transition-colors hover:bg-accent"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <div className="flex size-14 items-center justify-center rounded-full bg-foreground text-background">
        {icon}
      </div>
      <div className="space-y-0.5">
        <p className="text-sm font-bold tracking-[-0.02em] text-foreground">
          {title}
        </p>
        <p className="text-[11px] text-muted-foreground">{hint}</p>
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
      className="line-clamp-2 rounded-2xl border border-destructive/40 bg-secondary px-3 py-2 text-[11px] font-medium text-destructive"
      role="alert"
    >
      {children}
    </p>
  )
}

/** Props for {@link InputNodeInspectButton}. */
export interface InputNodeInspectButtonProps {
  ariaLabel: string
  onClick: () => void
}

/** Circular "expand to lightbox" button anchored inside {@link InputNodeMediaActions}. */
function InputNodeInspectButton({
  ariaLabel,
  onClick,
}: InputNodeInspectButtonProps) {
  return (
    <button
      aria-label={ariaLabel}
      className="studio-flat-bar inline-flex size-8 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.95]"
      onClick={onClick}
      type="button"
    >
      <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
    </button>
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

/** Props for {@link InputNodePillCta}. */
export type InputNodePillCtaProps = ComponentPropsWithoutRef<"button">

/** Small pill button (e.g. "Replace") used alongside the dropzone preview. */
function InputNodePillCta({ className, ...props }: InputNodePillCtaProps) {
  return (
    <button
      className={cn(
        "inline-flex h-8 items-center rounded-full bg-foreground px-3.5 text-xs font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.96] disabled:opacity-50",
        className
      )}
      type="button"
      {...props}
    />
  )
}

/** Props for {@link InputNodeRoot}. */
export type InputNodeRootProps = ComponentPropsWithoutRef<"form">

/** Outer `<form>` shared by every canvas input node. */
function InputNodeRoot({ className, ...props }: InputNodeRootProps) {
  return (
    <form
      className={cn(
        "nodrag nopan flex h-full w-full flex-col justify-between gap-3",
        className
      )}
      {...props}
    />
  )
}

/** Props for {@link InputNodeSubmitButton}. */
export type InputNodeSubmitButtonProps = ComponentPropsWithoutRef<"button">

/**
 * Full-width run/submit button shell. Callers supply the label + icon-bubble
 * children directly since the loading/idle content differs per run (casting,
 * direct cast, burst shooting).
 */
function InputNodeSubmitButton({
  className,
  ...props
}: InputNodeSubmitButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex h-10 w-full items-center justify-between rounded-full bg-foreground pr-1.5 pl-4 text-xs font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35",
        className
      )}
      type="submit"
      {...props}
    />
  )
}

/** Props for {@link InputNodeSubmitIconBubble}. */
export interface InputNodeSubmitIconBubbleProps {
  children: ReactNode
  /** `"icon"` (default, foreground-tinted glyph) or `"pulse"` (loading dot, no extra tint). */
  tone?: "icon" | "pulse"
}

/** Circular trailing bubble inside {@link InputNodeSubmitButton} (arrow icon or loading pulse). */
function InputNodeSubmitIconBubble({
  children,
  tone = "icon",
}: InputNodeSubmitIconBubbleProps) {
  return (
    <span
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-full bg-background",
        tone === "icon" && "text-foreground"
      )}
    >
      {children}
    </span>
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
 *     onFileSelected={handleSelfieUpload}
 *   >
 *     {selfieImage ? (
 *       <>
 *         <ProgressiveImage src={selfieImage} ... />
 *         <InputNode.MediaActions>
 *           <InputNode.InspectButton ariaLabel="Inspect reference portrait" onClick={openLightbox} />
 *           <InputNode.PillCta onClick={() => fileInputRef.current?.click()}>Replace</InputNode.PillCta>
 *         </InputNode.MediaActions>
 *       </>
 *     ) : (
 *       <InputNode.DropzoneEmpty icon={<UploadSimple />} onClick={() => fileInputRef.current?.click()} title="Drop reference portrait" />
 *     )}
 *   </InputNode.Dropzone>
 *   {error && <InputNode.Error>{error}</InputNode.Error>}
 *   <InputNode.SubmitButton disabled={!selfieImage}>
 *     <span>Generate cast</span>
 *     <InputNode.SubmitIconBubble><ArrowUpRight /></InputNode.SubmitIconBubble>
 *   </InputNode.SubmitButton>
 * </InputNode.Root>
 * ```
 */
export const InputNode = {
  Dropzone: InputNodeDropzone,
  DropzoneEmpty: InputNodeDropzoneEmpty,
  Error: InputNodeError,
  InspectButton: InputNodeInspectButton,
  MediaActions: InputNodeMediaActions,
  PillCta: InputNodePillCta,
  Root: InputNodeRoot,
  SubmitButton: InputNodeSubmitButton,
  SubmitIconBubble: InputNodeSubmitIconBubble,
} as const
