"use client"

import {
  Camera,
  Sparkle,
  VideoCamera,
  WarningCircle,
} from "@phosphor-icons/react"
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
  /** Base64 data URI of the uploaded 16:9 scene still. */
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
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label
          className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase"
          htmlFor="scene-brief-input"
        >
          OPTIONAL SCENE BRIEF (ACTION · STAGING · MOOD)
        </label>
        <span className="font-mono text-[11px] text-muted-foreground">
          Optional
        </span>
      </div>

      <textarea
        className="min-h-[110px] w-full rounded-md border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-foreground/50 focus:outline-none disabled:opacity-50"
        disabled={isLoading}
        id="scene-brief-input"
        maxLength={1000}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Describe what happens in the 5-second beat, or leave blank to let the Burst Shooting Director infer the action from the scene still..."
        rows={4}
        value={value}
      />

      <div className="space-y-1.5">
        <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
          Quick Dramatic Beats
        </span>
        <div className="flex flex-col gap-1.5">
          {PRESET_SCENE_BRIEFS.map((preset) => (
            <button
              className="rounded-md border border-border/70 bg-muted/25 px-3 py-1.5 text-left font-mono text-[11px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground disabled:opacity-50"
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
        <span className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
          @IMAGE 1 · SCENE VISUAL STILL (16:9 ENVIRONMENT ANCHOR)
        </span>
        {fileName && (
          <span className="max-w-[220px] truncate font-mono text-[11px] text-muted-foreground">
            {fileName}
          </span>
        )}
      </div>

      <div
        className={cn(
          "group relative aspect-video w-full overflow-hidden rounded-lg border transition-colors",
          sceneStillImage
            ? "border-border bg-card"
            : "border-dashed border-border/80 bg-muted/20 hover:border-foreground/40 hover:bg-muted/35"
        )}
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
          <figure className="relative h-full w-full">
            <Image
              alt="Uploaded visual still of the scene environment"
              className="h-full w-full object-cover"
              height={720}
              src={sceneStillImage}
              unoptimized
              width={1280}
            />
            <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 py-2.5 font-mono text-[11px] text-white/90">
              <span>@IMAGE 1 · SCENE LOCK SOURCE</span>
              <span>16:9 WIDESCREEN</span>
            </figcaption>
            <button
              className="absolute top-3 right-3 rounded-md border border-white/20 bg-black/70 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur-xs transition-colors hover:bg-black/90 disabled:opacity-50"
              disabled={isLoading}
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              Replace Scene Still
            </button>
          </figure>
        ) : (
          <UploadEmptyTrigger
            description="Bound as @Image 1 alongside @Image 2+ Character Sheets in Seedance 2.5"
            isDisabled={isLoading}
            onTriggerClick={() => fileInputRef.current?.click()}
            title="Drop a visual still of the scene or click to browse"
          />
        )}
      </div>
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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/60 pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 font-mono text-xs tracking-[0.18em] text-muted-foreground uppercase">
            <Camera aria-hidden="true" className="size-4" />
            <span>
              STEP 04 &amp; 05 — SCENE VISUAL STILL &amp; SUNBURST SHEETS
            </span>
          </div>
          <h2
            className="text-[clamp(1.25rem,1rem+1vw,1.75rem)] font-medium tracking-tight text-foreground"
            id="scene-stage-heading"
          >
            Stage the scene environment while character sheets complete
          </h2>
        </div>

        <button
          className="rounded-md border border-border px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
          onClick={onBackToVariants}
          type="button"
        >
          ← Adjust Selected Cast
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
    <div className="space-y-4">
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
            BURST SHOOTING DIRECTOR · BLOCKING OFF
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            .skills/burst-shooting-director/SKILL.md
          </span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Passes <code className="font-mono text-[11px]">@Image 1</code> (Scene
          Still), <code className="font-mono text-[11px]">@Image 2+</code> (16:9
          Three-Panel Character Sheets), and your brief to the{" "}
          <strong className="font-medium text-foreground">
            Burst Shooting Director
          </strong>{" "}
          agent, which generates six 5-second multi-camera burst videos
          (Framing, Focal length, 3D Orbit, Occlusion, Camera, Angle) using{" "}
          <code className="font-mono text-[11px]">
            bytedance/seedance-2.5/reference-to-video
          </code>{" "}
          in Draft mode.
        </p>
      </div>

      {statusMessage && (
        <div
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-4 py-3 font-mono text-xs text-amber-300"
        >
          <Sparkle
            aria-hidden="true"
            className="size-4 shrink-0 animate-spin"
            weight="fill"
          />
          <span>{statusMessage}</span>
        </div>
      )}

      <button
        className={cn(
          "inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-md px-5 text-sm font-medium transition-all",
          isDisabled || isLoading
            ? "cursor-not-allowed bg-muted text-muted-foreground"
            : "bg-foreground text-background shadow-xs hover:opacity-90"
        )}
        disabled={isDisabled || isLoading}
        onClick={() => void onSubmit()}
        type="button"
      >
        <VideoCamera
          aria-hidden="true"
          className={cn("size-4", isLoading && "animate-pulse")}
          weight="fill"
        />
        <span>
          {isLoading
            ? "Burst Shooting Director Rendering 6 × 5s Seedance 2.5 Videos..."
            : characterSheetsProgress.isAllReady
              ? "Run Burst Shooting Director (6 × 5s Seedance 2.5 Draft Videos)"
              : `Await Sheets (${characterSheetsProgress.completed}/${characterSheetsProgress.total}) & Run Burst Shooting Director`}
        </span>
      </button>
    </div>
  )
}
