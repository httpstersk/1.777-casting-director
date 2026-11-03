"use client"

import {
  ArrowsCounterClockwise,
  ArrowsOutSimple,
  WarningCircle,
} from "@phosphor-icons/react"
import Image from "next/image"
import type { ReactNode } from "react"

import type { CharacterSheetsProgress, InspectedMediaItem } from "@/lib/atoms"
import type { CharacterSheetStateEntry } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Props for {@link CharacterSheetTrayCard}. */
export interface CharacterSheetTrayCardProps {
  /** 0-based index in the selected cast (`@Image ${index + 2}` in Seedance 2.5). */
  castIndex: number
  /** State entry for this character's 16:9 Three-Panel Body Composite sheet. */
  entry: CharacterSheetStateEntry
  /** Source 3:4 portrait URL for thumbnail fallback while Sunburst is running. */
  portraitUrl?: string
  /** Callback to inspect the completed 16:9 composite sheet in the lightbox. */
  onInspect: (media: InspectedMediaItem) => void
  /** Callback to retry a failed character sheet generation. */
  onRetry: (variantNumber: number) => void
}

/** Props for {@link CharacterSheetTrayHeader}. */
export interface CharacterSheetTrayHeaderProps {
  /** Aggregate progress metrics across all selected character sheets. */
  progress: CharacterSheetsProgress
}

/** Props for {@link CharacterSheetTrayRoot}. */
export interface CharacterSheetTrayRootProps {
  /** Tray header and cards. */
  children: ReactNode
}

/**
 * Individual card for a selected character's background 16:9 Three-Panel Body Composite sheet.
 */
export function CharacterSheetTrayCard({
  castIndex,
  entry,
  onInspect,
  onRetry,
  portraitUrl,
}: CharacterSheetTrayCardProps) {
  const paddedVariant = String(entry.variantNumber).padStart(2, "0")
  const imageSlotTag = `@Image ${castIndex + 2}`

  return (
    <article className="flex flex-col overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex items-center gap-2 truncate">
          <span className="font-mono text-xs text-muted-foreground">
            {imageSlotTag}
          </span>
          <span className="truncate text-xs font-medium text-foreground">
            {entry.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            #{paddedVariant}
          </span>
          {entry.status === "ready" && entry.sheetImageUrl && (
            <button
              aria-label={`Inspect 16:9 character sheet for ${entry.label}`}
              className="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              onClick={() =>
                onInspect({
                  aspectRatio: "16:9",
                  caption: `${imageSlotTag} · Three-panel body composite (front, rear, portrait)`,
                  prompt: entry.prompt,
                  src: entry.sheetImageUrl!,
                  title: `Character sheet — ${entry.label} (Variant ${paddedVariant})`,
                })
              }
              type="button"
            >
              <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="relative aspect-video w-full overflow-hidden bg-secondary/40">
        {entry.status === "ready" && entry.sheetImageUrl ? (
          <Image
            alt={`16:9 three-panel composite character sheet for ${entry.label}`}
            className="h-full w-full object-cover"
            height={1152}
            src={entry.sheetImageUrl}
            unoptimized
            width={2048}
          />
        ) : entry.status === "error" ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center">
            <WarningCircle
              aria-hidden="true"
              className="size-4 text-destructive"
            />
            <p className="line-clamp-2 font-mono text-xs text-destructive">
              {entry.error ?? "Character sheet failed"}
            </p>
            <button
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs text-foreground transition-colors hover:bg-secondary"
              onClick={() => onRetry(entry.variantNumber)}
              type="button"
            >
              <ArrowsCounterClockwise aria-hidden="true" className="size-3" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <div className="relative flex h-full w-full items-center justify-center p-4">
            {portraitUrl && (
              <Image
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-10"
                height={400}
                src={portraitUrl}
                unoptimized
                width={300}
              />
            )}
            <div className="relative z-10 flex flex-col items-center gap-1.5 text-center">
              <span
                aria-hidden="true"
                className="size-2 animate-pulse rounded-full bg-signal"
              />
              <p className="text-xs font-medium text-foreground">
                Generating composite sheet...
              </p>
              <p className="font-mono text-[11px] text-muted-foreground">
                16:9 front, rear, and portrait
              </p>
            </div>
          </div>
        )}
      </div>
    </article>
  )
}

/**
 * Header bar for the background Character Sheet Tray.
 */
export function CharacterSheetTrayHeader({
  progress,
}: CharacterSheetTrayHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-xs font-medium text-foreground">
          Character sheets
        </h3>
        <span className="font-mono text-xs text-muted-foreground">
          16:9 composite
        </span>
      </div>

      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground tabular-nums">
        <span
          className={cn(
            "size-1.5 rounded-full",
            progress.isAllReady
              ? "bg-foreground"
              : progress.errored > 0
                ? "bg-destructive"
                : "animate-pulse bg-signal"
          )}
        />
        <span>
          {progress.isAllReady
            ? `${progress.total} ready`
            : `${progress.completed}/${progress.total} ready`}
        </span>
      </span>
    </div>
  )
}

/**
 * Root container for the background Character Sheet Tray.
 */
export function CharacterSheetTrayRoot({
  children,
}: CharacterSheetTrayRootProps) {
  return (
    <aside
      aria-label="Background character reference sheets"
      className="space-y-3 rounded-md border border-border bg-card p-4"
    >
      {children}
    </aside>
  )
}
