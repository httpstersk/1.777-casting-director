"use client"

import {
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type DragEvent,
  type ReactNode,
  type RefObject,
} from "react"

import { Button, ButtonBubble, type ButtonProps } from "@/components/ui/button"
import { ExpandIcon } from "@/lib/icons"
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
      className="flex h-full w-full flex-col items-center justify-center gap-3.5 bg-secondary p-6 text-center transition-colors hover:bg-accent focus-ring"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <div className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
        {icon}
      </div>
      <div className="space-y-0.5">
        <p className="text-sm font-semibold tracking-tight text-foreground">
          {title}
        </p>
        <p className="text-2xs text-muted-foreground">{hint}</p>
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
      className="line-clamp-2 rounded-field bg-destructive/10 px-3 py-2 text-2xs font-medium text-destructive"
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
    <Button
      aria-label={ariaLabel}
      onClick={onClick}
      size="icon-sm"
      variant="raised"
    >
      <ExpandIcon aria-hidden="true" />
    </Button>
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
export type InputNodePillCtaProps = Omit<ButtonProps, "size" | "variant">

/** Small pill button (e.g. "Replace") used alongside the dropzone preview. */
function InputNodePillCta(props: InputNodePillCtaProps) {
  return <Button size="sm" {...props} />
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
export type InputNodeSubmitButtonProps = Omit<ButtonProps, "size" | "type" | "variant">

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
    <Button
      className={cn("w-full", className)}
      size="lg"
      type="submit"
      {...props}
    />
  )
}

/** Props for {@link InputNodeSubmitIconBubble}. */
export interface InputNodeSubmitIconBubbleProps {
  children: ReactNode
}

/** Circular trailing bubble inside {@link InputNodeSubmitButton} (arrow icon or loading indicator). */
function InputNodeSubmitIconBubble({
  children,
}: InputNodeSubmitIconBubbleProps) {
  return <ButtonBubble>{children}</ButtonBubble>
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
 *     <InputNode.SubmitIconBubble><ProceedIcon /></InputNode.SubmitIconBubble>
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
