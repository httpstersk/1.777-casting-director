"use client"

import {
  DownloadSimple,
  Pause,
  Play,
  VideoCamera,
  WarningCircle,
} from "@phosphor-icons/react"
import { type ReactNode, type RefObject } from "react"

import type { BurstVideoResultItem } from "@/lib/pipeline/types"

/** Props for {@link BurstMonitorStageCard}. */
export interface BurstMonitorStageCardProps {
  /** Single 5-second Seedance 2.5 burst video result. */
  burst: BurstVideoResultItem
  /** Optional poster image URL (the uploaded 16:9 Scene Visual Still). */
  posterUrl?: string | null
}

/** Props for {@link BurstMonitorStageGrid}. */
export interface BurstMonitorStageGridProps {
  /** Six burst monitor cards. */
  children: ReactNode
  /** Container ref used to synchronize playback across all six `<video>` elements. */
  gridRef: RefObject<HTMLDivElement | null>
}

/** Props for {@link BurstMonitorStagePromptDrawer}. */
export interface BurstMonitorStagePromptDrawerProps {
  /** Full Seedance 2.5 multi-cut or continuous prompt string. */
  prompt: string
}

/** Props for {@link BurstMonitorStageRoot}. */
export interface BurstMonitorStageRootProps {
  /** Stage children. */
  children: ReactNode
}

/** Props for {@link BurstMonitorStageSceneLockBanner}. */
export interface BurstMonitorStageSceneLockBannerProps {
  /** Blocking diagram status (`"Blocking Diagram: skipped."`). */
  blockingDiagram: string
  /** Recommended run order across the six bursts. */
  runOrder: string
  /** 1-line scene lock summarizing subject, action, lighting, and atmosphere. */
  sceneLock: string
}

/** Props for {@link BurstMonitorStageToolbar}. */
export interface BurstMonitorStageToolbarProps {
  /** Callback to navigate back to Step 4 Scene Setup. */
  onBackToScene: () => void
  /** Callback to pause all 6 burst monitors simultaneously. */
  onPauseAll: () => void
  /** Callback to play all 6 burst monitors simultaneously from 0.0s. */
  onPlayAll: () => void
}

/**
 * Single 16:9 cinema monitor card for one of the six 5-second Seedance 2.5 Draft bursts.
 */
export function BurstMonitorStageCard({
  burst,
  posterUrl,
}: BurstMonitorStageCardProps) {
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card/70">
      <div className="flex items-center justify-between border-b border-border/60 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded-xs bg-foreground px-1.5 py-0.5 font-mono text-[10px] font-semibold text-background">
            BURST {burst.burstId}
          </span>
          <h3 className="text-xs font-semibold tracking-tight text-foreground">
            {burst.title}
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full border border-border/80 bg-muted/40 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
            {burst.grammar} · {burst.durationSeconds}s
          </span>

          {burst.success && burst.videoUrl && (
            <a
              aria-label={`Download ${burst.title} MP4`}
              className="inline-flex size-6 items-center justify-center rounded-md border border-border/80 bg-background text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
              download={`seedance-2.5-burst-${burst.burstId.toLowerCase()}.mp4`}
              href={burst.videoUrl}
            >
              <DownloadSimple aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </div>
      </div>

      <div className="relative aspect-video w-full overflow-hidden bg-black">
        {burst.success && burst.videoUrl ? (
          <video
            className="h-full w-full object-contain"
            controls
            height={720}
            loop
            playsInline
            poster={posterUrl ?? undefined}
            preload="metadata"
            src={burst.videoUrl}
            width={1280}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-5 text-center">
            <WarningCircle
              aria-hidden="true"
              className="size-6 text-destructive"
            />
            <span className="font-mono text-xs text-destructive">
              Burst {burst.burstId} Generation Failed
            </span>
            {burst.error && (
              <p className="line-clamp-3 font-mono text-[10px] text-muted-foreground">
                {burst.error}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="p-3.5">
        <BurstMonitorStagePromptDrawer prompt={burst.prompt} />
      </div>
    </article>
  )
}

/**
 * 3x2 multi-camera monitor wall grid for the six 5-second Seedance 2.5 Draft bursts.
 */
export function BurstMonitorStageGrid({
  children,
  gridRef,
}: BurstMonitorStageGridProps) {
  return (
    <div
      className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
      ref={gridRef}
    >
      {children}
    </div>
  )
}

/**
 * Native `<details>` disclosure drawer displaying the copy-ready Seedance 2.5 prompt.
 */
export function BurstMonitorStagePromptDrawer({
  prompt,
}: BurstMonitorStagePromptDrawerProps) {
  return (
    <details className="group text-xs text-muted-foreground">
      <summary className="cursor-pointer font-mono text-[10px] tracking-[0.14em] uppercase select-none hover:text-foreground">
        Seedance 2.5 Prompt (0–1s · 1–2.5s · 2.5–4s · 4–5s + Audio)
      </summary>
      <pre
        className="mt-2.5 max-h-48 overflow-y-auto rounded-md border border-border/60 bg-muted/30 p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-foreground/90"
        tabIndex={0}
      >
        <code>{prompt}</code>
      </pre>
    </details>
  )
}

/**
 * Root section for Step 6 (6× 5-second Seedance 2.5 Draft Burst Monitors).
 */
export function BurstMonitorStageRoot({
  children,
}: BurstMonitorStageRootProps) {
  return (
    <section aria-labelledby="burst-stage-heading" className="space-y-6">
      {children}
    </section>
  )
}

/**
 * Banner displaying the Burst Shooting Director's Scene Lock, Blocking status, and Run Order.
 */
export function BurstMonitorStageSceneLockBanner({
  blockingDiagram,
  runOrder,
  sceneLock,
}: BurstMonitorStageSceneLockBannerProps) {
  return (
    <div className="grid gap-3 rounded-xl border border-border/80 bg-muted/20 p-4 lg:grid-cols-[2fr_1fr_1fr]">
      <div className="space-y-1">
        <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
          SCENE LOCK (SHARED ACROSS ALL 6 BURSTS)
        </span>
        <p className="text-xs leading-relaxed text-foreground/90">
          {sceneLock}
        </p>
      </div>

      <div className="space-y-1 border-t border-border/60 pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
        <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
          PRIORITY RUN ORDER
        </span>
        <p className="font-mono text-xs leading-relaxed text-foreground/90">
          {runOrder}
        </p>
      </div>

      <div className="space-y-1 border-t border-border/60 pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
        <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
          BLOCKING MODE
        </span>
        <p className="font-mono text-xs leading-relaxed text-muted-foreground">
          {blockingDiagram}
        </p>
      </div>
    </div>
  )
}

/**
 * Header and synchronized multi-monitor playback toolbar for Step 6.
 */
export function BurstMonitorStageToolbar({
  onBackToScene,
  onPauseAll,
  onPlayAll,
}: BurstMonitorStageToolbarProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/60 pb-5">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 font-mono text-xs tracking-[0.18em] text-muted-foreground uppercase">
          <VideoCamera aria-hidden="true" className="size-4" />
          <span>STEP 06 — BURST SHOOTING DIRECTOR · SEEDANCE 2.5 DRAFT</span>
        </div>
        <h2
          className="text-[clamp(1.25rem,1rem+1vw,1.75rem)] font-medium tracking-tight text-foreground"
          id="burst-stage-heading"
        >
          6 × 5-Second Multi-Camera Burst Monitor Wall
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          className="rounded-md border border-border px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
          onClick={onBackToScene}
          type="button"
        >
          ← Edit Scene / Brief
        </button>

        <button
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-3 py-1.5 font-mono text-xs text-foreground transition-colors hover:bg-muted"
          onClick={onPauseAll}
          type="button"
        >
          <Pause aria-hidden="true" className="size-3.5" weight="fill" />
          <span>Pause All</span>
        </button>

        <button
          className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-3.5 py-1.5 font-mono text-xs font-medium text-background transition-opacity hover:opacity-90"
          onClick={onPlayAll}
          type="button"
        >
          <Play aria-hidden="true" className="size-3.5" weight="fill" />
          <span>Sync Play All 6 Monitors</span>
        </button>
      </div>
    </div>
  )
}
