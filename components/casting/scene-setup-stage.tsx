"use client"

import { WarningCircle } from "@phosphor-icons/react"
import Image from "next/image"
import { type ChangeEvent, type DragEvent, type ReactNode, useRef } from "react"

import type { CharacterSheetsProgress } from "@/lib/atoms"
import { cn } from "@/lib/utils"

import { UploadEmptyTrigger } from "./upload-empty-trigger"

/** Props for {@link SceneSetupStageBriefInput}. */
export interface SceneSetupStageBriefInputProps {
  /** Whether the input is disabled while burst shooting is running. */
  isLoading: boolean
  /** Current optional scene brief text. */
  value: string
  /** Callback invoked when the scene brief text changes. */
  onChange: (value: string) => void
}

/** Props for {@link SceneSetupStageDropzone}. */
export interface SceneSetupStageDropzoneProps {
  /** Filename of the uploaded scene still, if any. */
  fileName: string | null
  /** Whether burst shooting is currently running. */
  isLoading: boolean
  /** Base64 data URI or URL of the uploaded 16:9 scene still. */
  sceneStillImage: string | null
  /** Callback invoked when the user uploads or drops a scene still file. */
  onUploadFile: (file: File) => Promise<void>
}

/** Props for {@link SceneSetupStageRoot}. */
export interface SceneSetupStageRootProps {
  /** Stage children. */
  children: ReactNode
  /** Callback to return to Step 3 cast selection. */
  onBackToVariants: () => void
}

/** Props for {@link SceneSetupStageSubmitBar}. */
export interface SceneSetupStageSubmitBarProps {
  /** Progress metrics for background character sheets. */
  characterSheetsProgress: CharacterSheetsProgress
  /** Error message from the Burst Shooting Director step, if any. */
  error: string | null
  /** Whether the submit button is disabled (e.g. no scene still uploaded). */
  isDisabled: boolean
  /** Whether the Burst Shooting Director agent is currently running. */
  isLoading: boolean
  /** Live status message while synchronizing sheets or generating bursts. */
  statusMessage: string | null
  /** Callback to trigger the Burst Shooting Director agent. */
  onSubmit: () => Promise<void>
}

const PRESET_SCENE_BRIEFS: readonly string[] = [
  "Tense late-night rendezvous across a rain-slick concrete courtyard; steam rising from vents as the lead turns sharply toward an unseen footsteps cue.",
  "Quiet standoff inside a brutalist control room; flickering CRT telemetry casts cold cyan across the table before the protagonist leans forward.",
  "Dawn arrival on a wind-swept industrial pier; heavy fog rolling off the water while the cast scans the horizon.",
]

/**
 * Optional dramatic brief input with preset scene beat suggestions.
 */
export function SceneSetupStageBriefInput({
  isLoading,
  onChange,
  value,
}: SceneSetupStageBriefInputProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label
          className="text-xs font-medium text-foreground"
          htmlFor="scene-brief-input"
        >
          Scene brief
        </label>
        <span className="font-mono text-xs text-muted-foreground">
          Optional
        </span>
      </div>

      <textarea
        className="min-h-[108px] w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none disabled:opacity-50"
        disabled={isLoading}
        id="scene-brief-input"
        maxLength={1000}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Describe what happens in the 5-second beat, or leave blank to infer the action from the scene still..."
        rows={4}
        value={value}
      />

      <div className="space-y-1.5">
        <span className="font-mono text-xs text-muted-foreground">Presets</span>
        <div className="flex flex-col gap-1.5">
          {PRESET_SCENE_BRIEFS.map((preset) => (
            <button
              className="rounded-md border border-border bg-card px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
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

/**
 * 16:9 widescreen dropzone and preview for the Scene Visual Still (`@Image 1`).
 */
export function SceneSetupStageDropzone({
  fileName,
  isLoading,
  onUploadFile,
  sceneStillImage,
}: SceneSetupStageDropzoneProps) {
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
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-foreground">Scene still</span>
        <span className="font-mono text-xs text-muted-foreground">
          @Image 1 · 16:9
        </span>
      </div>

      <div
        className="group relative aspect-video w-full overflow-hidden rounded-md border border-border bg-card transition-colors"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <input
          accept="image/jpeg,image/png,image/webp"
          aria-label="Upload visual still of the scene"
          className="sr-only"
          disabled={isLoading}
          onChange={handleFileChange}
          ref={fileInputRef}
          type="file"
        />

        {sceneStillImage ? (
          <Image
            alt="Uploaded visual still of the scene environment"
            className="h-full w-full object-cover"
            height={720}
            src={sceneStillImage}
            unoptimized
            width={1280}
          />
        ) : (
          <UploadEmptyTrigger
            description="JPEG, PNG, or WebP · 16:9 environment reference"
            isDisabled={isLoading}
            onTriggerClick={() => fileInputRef.current?.click()}
            title="Drop scene still or click to browse"
          />
        )}
      </div>

      {sceneStillImage && (
        <div className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-xs">
          <span className="truncate font-mono text-muted-foreground">
            {fileName ?? "Scene still"}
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
 * Root section for Step 4 & Step 5 (Scene Visual Still Upload & Background Character Sheets).
 */
export function SceneSetupStageRoot({
  children,
  onBackToVariants,
}: SceneSetupStageRootProps) {
  return (
    <section aria-labelledby="scene-stage-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h2
            className="text-base font-medium text-foreground"
            id="scene-stage-heading"
          >
            Scene setup
          </h2>
          <p className="text-xs text-muted-foreground">
            Upload a 16:9 scene still and optional action brief.
          </p>
        </div>

        <button
          className="h-8 rounded-md border border-border bg-card px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          onClick={onBackToVariants}
          type="button"
        >
          Back to cast
        </button>
      </div>

      {children}
    </section>
  )
}

/**
 * Action bar for launching Step 6 (Burst Shooting Director + 6× Seedance 2.5 Draft videos).
 */
export function SceneSetupStageSubmitBar({
  characterSheetsProgress,
  error,
  isDisabled,
  isLoading,
  onSubmit,
  statusMessage,
}: SceneSetupStageSubmitBarProps) {
  return (
    <div className="space-y-3">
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

      {statusMessage && (
        <div
          aria-live="polite"
          className="flex items-center gap-2 rounded-md border border-border bg-card px-3.5 py-2.5 font-mono text-xs text-foreground"
        >
          <span
            aria-hidden="true"
            className="size-2 shrink-0 animate-pulse rounded-full bg-signal"
          />
          <span>{statusMessage}</span>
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
        onClick={() => void onSubmit()}
        type="button"
      >
        {isLoading && (
          <span
            aria-hidden="true"
            className="size-2 animate-pulse rounded-full bg-signal"
          />
        )}
        <span>
          {isLoading
            ? "Generating 6 burst videos..."
            : characterSheetsProgress.isAllReady
              ? "Generate 6 burst videos"
              : `Await sheets (${characterSheetsProgress.completed}/${characterSheetsProgress.total}) & generate bursts`}
        </span>
      </button>
    </div>
  )
}
