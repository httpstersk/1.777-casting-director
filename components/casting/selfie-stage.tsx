"use client"

import { WarningCircle } from "@phosphor-icons/react"
import Image from "next/image"
import {
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type ReactNode,
  useRef,
} from "react"

import { cn } from "@/lib/utils"

import { UploadEmptyTrigger } from "./upload-empty-trigger"

/** Props for {@link SelfieStageDropzone}. */
export interface SelfieStageDropzoneProps {
  /** Filename of the currently uploaded selfie, if any. */
  fileName: string | null
  /** Whether the Casting Director agent is currently running. */
  isLoading: boolean
  /** Base64 data URI or URL of the uploaded selfie preview. */
  selfieImage: string | null
  /** Callback invoked when the user selects or drops a valid image file. */
  onUploadFile: (file: File) => Promise<void>
}

/** Props for {@link SelfieStageForm}. */
export interface SelfieStageFormProps {
  /** Child dropzone inside the form. */
  children: ReactNode
  /** Error message returned by the Casting Director endpoint, if any. */
  error: string | null
  /** Whether the form can be submitted. */
  isDisabled: boolean
  /** Whether the Face Variation Casting Director agent is currently executing. */
  isLoading: boolean
  /** Callback to run the Face Variation Casting Director agent. */
  onSubmit: () => Promise<void>
}

/** Props for {@link SelfieStageRoot}. */
export interface SelfieStageRootProps {
  /** Stage children. */
  children: ReactNode
}

/**
 * 3:4 portrait dropzone and preview for the user's reference portrait.
 */
export function SelfieStageDropzone({
  fileName,
  isLoading,
  onUploadFile,
  selfieImage,
}: SelfieStageDropzoneProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    await onUploadFile(file)
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (isLoading) return
    const file = event.dataTransfer.files?.[0]
    if (file && file.type.startsWith("image/")) {
      await onUploadFile(file)
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
  }

  return (
    <div className="space-y-2">
      <div
        className="group relative aspect-[3/4] w-full overflow-hidden rounded-md border border-border bg-card transition-colors"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <input
          accept="image/jpeg,image/png,image/webp"
          aria-label="Upload reference selfie photo"
          className="sr-only"
          disabled={isLoading}
          onChange={handleFileChange}
          ref={fileInputRef}
          type="file"
        />

        {selfieImage ? (
          <Image
            alt="Uploaded reference portrait"
            className="h-full w-full object-cover"
            height={1200}
            priority
            src={selfieImage}
            unoptimized
            width={900}
          />
        ) : (
          <UploadEmptyTrigger
            description="JPEG, PNG, or WebP · 3:4"
            isDisabled={isLoading}
            onTriggerClick={() => fileInputRef.current?.click()}
            title="Drop portrait or click to browse"
          />
        )}
      </div>

      {selfieImage && (
        <div className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-xs">
          <span className="truncate font-mono text-muted-foreground">
            {fileName ?? "Reference portrait"}
          </span>
          <button
            className="shrink-0 font-medium text-foreground transition-colors hover:text-muted-foreground disabled:opacity-50"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
            type="button"
          >
            Replace
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * Form wrapper for triggering the Face Variation Casting Director agent.
 */
export function SelfieStageForm({
  children,
  error,
  isDisabled,
  isLoading,
  onSubmit,
}: SelfieStageFormProps) {
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await onSubmit()
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      {children}

      {error && (
        <div
          className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
          role="alert"
        >
          <WarningCircle
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />
          <span>{error}</span>
        </div>
      )}

      <button
        className={cn(
          "inline-flex h-10 w-full items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors",
          isDisabled || isLoading
            ? "cursor-not-allowed border border-border bg-secondary text-muted-foreground"
            : "bg-foreground text-background hover:bg-foreground/85"
        )}
        disabled={isDisabled || isLoading}
        type="submit"
      >
        {isLoading && (
          <span
            aria-hidden="true"
            className="size-2 animate-pulse rounded-full bg-signal"
          />
        )}
        <span>
          {isLoading ? "Generating 10 variants..." : "Generate 10 variants"}
        </span>
      </button>
    </form>
  )
}

/**
 * Root section for Step 1 (Portrait Upload & Casting Generation).
 */
export function SelfieStageRoot({ children }: SelfieStageRootProps) {
  return (
    <section
      aria-labelledby="selfie-stage-heading"
      className="mx-auto max-w-sm space-y-5 py-4"
    >
      <div className="space-y-1">
        <h1
          className="text-base font-medium text-foreground"
          id="selfie-stage-heading"
        >
          Reference portrait
        </h1>
        <p className="text-xs text-muted-foreground">
          Upload a portrait to generate 10 character variations.
        </p>
      </div>
      {children}
    </section>
  )
}
