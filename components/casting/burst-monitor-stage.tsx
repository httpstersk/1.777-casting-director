"use client"

import {
  DownloadSimple,
  Pause,
  Play,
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
    <article className="flex flex-col overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <div className="flex items-center gap-2 truncate">
          <span className="font-mono text-xs text-muted-foreground">
            Burst {burst.burstId}
          </span>
          <h3 className="truncate text-xs font-medium text-foreground">
            {burst.title}
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {burst.grammar} · {burst.durationSeconds}s
          </span>

          {burst.success && burst.videoUrl && (
            <a
              aria-label={`Download ${burst.title} MP4`}
              className="inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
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
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-5 text-center">
            <WarningCircle
              aria-hidden="true"
              className="size-5 text-destructive"
            />
            <span className="font-mono text-xs text-destructive">
              Burst {burst.burstId} failed
            </span>
            {burst.error && (
              <p className="line-clamp-3 font-mono text-[11px] text-muted-foreground">
                {burst.error}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-border p-3">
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
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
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
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer font-mono text-[11px] select-none hover:text-foreground">
        Prompt
      </summary>
      <pre
        className="mt-2 max-h-48 overflow-y-auto rounded-sm border border-border bg-secondary/40 p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-foreground"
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
    <div className="grid gap-px overflow-hidden rounded-md border border-border bg-border lg:grid-cols-[2fr_1fr_1fr]">
      <div className="space-y-1 bg-card p-4">
        <span className="font-mono text-xs text-muted-foreground">
          Scene lock
        </span>
        <p className="text-xs leading-relaxed text-foreground">{sceneLock}</p>
      </div>

      <div className="space-y-1 bg-card p-4">
        <span className="font-mono text-xs text-muted-foreground">
          Run order
        </span>
        <p className="font-mono text-xs leading-relaxed text-foreground">
          {runOrder}
        </p>
      </div>

      <div className="space-y-1 bg-card p-4">
        <span className="font-mono text-xs text-muted-foreground">
          Blocking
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
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
      <div className="space-y-1">
        <h2
          className="text-base font-medium text-foreground"
          id="burst-stage-heading"
        >
          Burst monitors
        </h2>
        <p className="text-xs text-muted-foreground">
          Six 5-second multi-camera variations · Seedance 2.5
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          className="h-8 rounded-md border border-border bg-card px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          onClick={onBackToScene}
          type="button"
        >
          Back to scene
        </button>

        <button
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs text-foreground transition-colors hover:bg-secondary"
          onClick={onPauseAll}
          type="button"
        >
          <Pause aria-hidden="true" className="size-3.5" weight="fill" />
          <span>Pause all</span>
        </button>

        <button
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-foreground px-3.5 text-xs font-medium text-background transition-colors hover:bg-foreground/85"
          onClick={onPlayAll}
          type="button"
        >
          <Play aria-hidden="true" className="size-3.5" weight="fill" />
          <span>Play all</span>
        </button>
      </div>
    </div>
  )
}
