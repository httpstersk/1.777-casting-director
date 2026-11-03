"use client"

import { Sparkle, UserFocus, WarningCircle } from "@phosphor-icons/react"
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
  /** Base64 data URI of the uploaded selfie preview. */
  selfieImage: string | null
  /** Callback invoked when the user selects or drops a valid image file. */
  onUploadFile: (file: File) => Promise<void>
}

/** Props for {@link SelfieStageForm}. */
export interface SelfieStageFormProps {
  /** Child inputs and dropzone inside the form. */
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

/** Props for {@link SelfieStageSteerInput}. */
export interface SelfieStageSteerInputProps {
  /** Whether the input is disabled during agent execution. */
  isLoading: boolean
  /** Current optional 1-line creative direction value. */
  value: string
  /** Callback invoked when the steering note changes. */
  onChange: (value: string) => void
}

const PRESET_STEERING_NOTES: readonly string[] = [
  "1970s New Hollywood gritty neo-noir, Kodak 5254 35mm grain",
  "Near-future orbital mining colony crew, weathered utilitarian realism",
  "1960s French New Wave monochrome street cinema, Ilford HP5",
  "Late-Medieval Northern European court intrigue, painterly natural candlelight",
]

/**
 * 3:4 portrait dropzone and contact-frame preview for the user's reference selfie.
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
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
          IMAGE 1 · REFERENCE SELFIE (3:4)
        </span>
        {fileName && (
          <span className="max-w-[200px] truncate font-mono text-[11px] text-muted-foreground">
            {fileName}
          </span>
        )}
      </div>

      <div
        className={cn(
          "group relative mx-auto aspect-[3/4] w-full max-w-[360px] overflow-hidden rounded-lg border transition-colors",
          selfieImage
            ? "border-border bg-card"
            : "border-dashed border-border/80 bg-muted/20 hover:border-foreground/40 hover:bg-muted/35"
        )}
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
          <figure className="relative h-full w-full">
            <Image
              alt="Uploaded user selfie reference for identity lock"
              className="h-full w-full object-cover"
              height={1200}
              priority
              src={selfieImage}
              unoptimized
              width={900}
            />
            <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3.5 py-3 font-mono text-[11px] text-white/90">
              <span>IDENTITY ANCHOR SOURCE</span>
              <span>3:4 PORTRAIT</span>
            </figcaption>
            <button
              className="absolute top-3 right-3 rounded-md border border-white/20 bg-black/70 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur-xs transition-colors hover:bg-black/90 disabled:opacity-50"
              disabled={isLoading}
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              Replace Photo
            </button>
          </figure>
        ) : (
          <UploadEmptyTrigger
            description="JPEG, PNG, or WebP · Locks skull, eye, and jaw geometry"
            isDisabled={isLoading}
            onTriggerClick={() => fileInputRef.current?.click()}
            title="Drop a selfie or click to browse"
          />
        )}
      </div>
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
    <form
      className="mx-auto grid max-w-4xl gap-8 lg:grid-cols-[360px_1fr] lg:items-start"
      onSubmit={handleSubmit}
    >
      {children}

      <div className="flex flex-col gap-5 lg:col-start-2">
        {error && (
          <div
            className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive"
            role="alert"
          >
            <WarningCircle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <span>{error}</span>
          </div>
        )}

        <div className="rounded-lg border border-border/70 bg-muted/20 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
              AGENT SKILL PIPELINE
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              .skills/face-variation-casting-director/SKILL.md
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            The{" "}
            <strong className="font-medium text-foreground">
              Face Variation Casting Director
            </strong>{" "}
            loads its Markdown skill inside a{" "}
            <code className="font-mono text-[11px]">just-bash</code> sandbox,
            extracts a forensic anatomical Identity Anchor from your selfie, and
            dispatches 10 parallel 2K portrait edits via{" "}
            <code className="font-mono text-[11px]">
              fal-ai/nano-banana-pro/edit
            </code>
            .
          </p>
        </div>

        <button
          className={cn(
            "inline-flex h-11 items-center justify-center gap-2.5 rounded-md px-5 text-sm font-medium transition-all",
            isDisabled || isLoading
              ? "cursor-not-allowed bg-muted text-muted-foreground"
              : "bg-foreground text-background shadow-xs hover:opacity-90"
          )}
          disabled={isDisabled || isLoading}
          type="submit"
        >
          <Sparkle
            aria-hidden="true"
            className={cn("size-4", isLoading && "animate-spin")}
            weight="fill"
          />
          <span>
            {isLoading
              ? "Casting Director Agent Generating 10 Nano Banana Pro Variants..."
              : "Run Face Variation Casting Director (10 Variants)"}
          </span>
        </button>
      </div>
    </form>
  )
}

/**
 * Root section for Step 1 (Selfie Upload & Face Variation Casting Director).
 */
export function SelfieStageRoot({ children }: SelfieStageRootProps) {
  return (
    <section aria-labelledby="selfie-stage-heading" className="space-y-8">
      <div className="mx-auto max-w-4xl space-y-2 border-b border-border/60 pb-6">
        <div className="flex items-center gap-2 font-mono text-xs tracking-[0.18em] text-muted-foreground uppercase">
          <UserFocus aria-hidden="true" className="size-4" />
          <span>STEP 01 — IDENTITY LOCK &amp; CASTING EXPLORATION</span>
        </div>
        <h2
          className="text-[clamp(1.35rem,1.1rem+1.1vw,2rem)] font-medium tracking-tight text-foreground"
          id="selfie-stage-heading"
        >
          Upload a selfie to cast 10 coherent character archetypes
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Your facial bone structure, eye spacing, and nose bridge are locked
          into a verbatim Identity Anchor while hair, grooming, age impression,
          and wardrobe transform across ten 3:4 portraits.
        </p>
      </div>
      {children}
    </section>
  )
}

/**
 * Optional world/era creative direction input with 1-click preset pills.
 */
export function SelfieStageSteerInput({
  isLoading,
  onChange,
  value,
}: SelfieStageSteerInputProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label
          className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase"
          htmlFor="casting-steer-input"
        >
          OPTIONAL CREATIVE STEERING (WORLD · ERA · FILM LOOK)
        </label>
        <span className="font-mono text-[11px] text-muted-foreground">
          Optional
        </span>
      </div>

      <textarea
        className="min-h-[96px] w-full rounded-md border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-foreground/50 focus:outline-none disabled:opacity-50"
        disabled={isLoading}
        id="casting-steer-input"
        maxLength={500}
        onChange={(event) => onChange(event.target.value)}
        placeholder="e.g., 1970s espionage thriller set in West Berlin, Kodak 5254 35mm grain, muted tungsten & overcast daylight..."
        rows={3}
        value={value}
      />

      <div className="space-y-1.5">
        <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
          Preset World Directions
        </span>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_STEERING_NOTES.map((preset) => (
            <button
              className="rounded-full border border-border/80 bg-muted/30 px-2.5 py-1 text-left font-mono text-[11px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground disabled:opacity-50"
              disabled={isLoading}
              key={preset}
              onClick={() => onChange(preset)}
              type="button"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
