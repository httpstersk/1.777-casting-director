"use client"

import {
  ArrowsCounterClockwise,
  ArrowsOutSimple,
  Check,
  Sparkle,
  Stack,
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
    <article className="flex flex-col overflow-hidden rounded-lg border border-border/80 bg-card/60">
      <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
        <div className="flex items-center gap-2 truncate">
          <span className="rounded-xs bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground">
            {imageSlotTag}
          </span>
          <span className="truncate text-xs font-medium text-foreground">
            {entry.label}
          </span>
        </div>

        <span className="font-mono text-[10px] text-muted-foreground">
          Var #{paddedVariant}
        </span>
      </div>

      <div className="relative aspect-video w-full overflow-hidden bg-muted/25">
        {entry.status === "ready" && entry.sheetImageUrl ? (
          <>
            <Image
              alt={`16:9 Three-Panel Body Composite character sheet for ${entry.label}`}
              className="h-full w-full object-cover"
              height={1152}
              src={entry.sheetImageUrl}
              unoptimized
              width={2048}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/35 to-transparent px-3 py-2 font-mono text-[10px] text-white/90">
              <span>BODY FRONT · REAR · PORTRAIT</span>
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <Check aria-hidden="true" className="size-3" weight="bold" />
                <span>16:9 Ready</span>
              </span>
            </div>
            <button
              aria-label={`Inspect 16:9 character sheet for ${entry.label}`}
              className="absolute top-2.5 right-2.5 flex size-7 items-center justify-center rounded-md border border-white/20 bg-black/70 text-white backdrop-blur-xs transition-colors hover:bg-black/90"
              onClick={() =>
                onInspect({
                  aspectRatio: "16:9",
                  caption: `${imageSlotTag} · Three-Panel Body Composite (Body Front headless · Rear · Portrait)`,
                  prompt: entry.prompt,
                  src: entry.sheetImageUrl!,
                  title: `Character Sheet — ${entry.label} (Variant #${paddedVariant})`,
                })
              }
              type="button"
            >
              <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
            </button>
          </>
        ) : entry.status === "error" ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center">
            <WarningCircle
              aria-hidden="true"
              className="size-5 text-destructive"
            />
            <p className="line-clamp-2 font-mono text-[11px] text-destructive">
              {entry.error ?? "Sunburst sheet failed"}
            </p>
            <button
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 font-mono text-[11px] text-foreground hover:bg-muted"
              onClick={() => onRetry(entry.variantNumber)}
              type="button"
            >
              <ArrowsCounterClockwise aria-hidden="true" className="size-3" />
              <span>Retry Sheet</span>
            </button>
          </div>
        ) : (
          <div className="relative flex h-full w-full items-center justify-center p-4">
            {portraitUrl && (
              <Image
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-15 blur-xs"
                height={400}
                src={portraitUrl}
                unoptimized
                width={300}
              />
            )}
            <div className="relative z-10 flex flex-col items-center gap-2 text-center">
              <Sparkle
                aria-hidden="true"
                className="size-5 animate-spin text-amber-400"
                weight="fill"
              />
              <p className="font-mono text-[11px] font-medium text-foreground">
                GPT Image 2.5 Sunburst Generating...
              </p>
              <p className="font-mono text-[10px] text-muted-foreground">
                16:9 Three-Panel Composite (Body Front · Rear · Portrait)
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
        <Stack aria-hidden="true" className="size-4 text-muted-foreground" />
        <h3 className="font-mono text-xs font-medium tracking-[0.14em] text-foreground uppercase">
          STEP 05 (BACKGROUND) — THREE-PANEL CHARACTER SHEETS (GPT IMAGE 2.5
          SUNBURST)
        </h3>
      </div>

      <span
        className={cn(
          "rounded-full border px-2.5 py-0.5 font-mono text-[11px]",
          progress.isAllReady
            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-400"
            : progress.errored > 0
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-amber-500/35 bg-amber-500/10 text-amber-300"
        )}
      >
        {progress.isAllReady
          ? `All ${progress.total} Character Sheet${progress.total === 1 ? "" : "s"} Locked`
          : `${progress.completed}/${progress.total} Sheets Ready in Background`}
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
      className="space-y-3.5 rounded-xl border border-border/80 bg-muted/15 p-4"
    >
      {children}
    </aside>
  )
}
