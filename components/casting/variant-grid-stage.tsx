"use client"

import { ArrowsOutSimple, Check } from "@phosphor-icons/react"
import Image from "next/image"
import type { ReactNode } from "react"

import type { CharacterSheetsProgress, InspectedMediaItem } from "@/lib/atoms"
import type {
  CharacterSheetStateEntry,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Props for {@link VariantGridStageActionFooter}. */
export interface VariantGridStageActionFooterProps {
  /** Progress metrics for background GPT Image 2.5 Sunburst character sheets. */
  characterSheetsProgress: CharacterSheetsProgress
  /** Number of currently selected variants. */
  selectedCount: number
  /** Callback to return to Step 1 selfie upload. */
  onBackToSelfie: () => void
  /** Callback to confirm the selected cast and advance to Step 4 scene setup. */
  onConfirmCast: () => void
}

/** Props for {@link VariantGridStageCard}. */
export interface VariantGridStageCardProps {
  /** Whether the user has selected this character variant. */
  isSelected: boolean
  /** Background character sheet status entry for this variant, if started. */
  sheetEntry?: CharacterSheetStateEntry
  /** The generated Nano Banana Pro variant item. */
  variant: FaceVariantResultItem
  /** Callback to inspect the 3:4 portrait in the full-resolution lightbox. */
  onInspect: (media: InspectedMediaItem) => void
  /** Callback to toggle selection of this variant. */
  onToggleSelect: (variant: FaceVariantResultItem) => void
}

/** Props for {@link VariantGridStageGrid}. */
export interface VariantGridStageGridProps {
  /** Variant cards rendered inside the 5x2 contact sheet grid. */
  children: ReactNode
}

/** Props for {@link VariantGridStageIdentityBanner}. */
export interface VariantGridStageIdentityBannerProps {
  /** 1-line summary of the shared world, era, and film stock treatment. */
  coherenceNote: string
  /** Verbatim 2-3 sentence anatomical identity anchor shared across all 10 prompts. */
  identityAnchor: string
  /** 1-line forensic read of the uploaded reference selfie. */
  referenceRead: string
}

/** Props for {@link VariantGridStageRoot}. */
export interface VariantGridStageRootProps {
  /** Stage children. */
  children: ReactNode
}

function VariantSheetStatusBadge({
  sheetEntry,
}: {
  sheetEntry?: CharacterSheetStateEntry
}) {
  if (!sheetEntry || sheetEntry.status === "idle") {
    return null
  }

  const dotClass =
    sheetEntry.status === "ready"
      ? "bg-foreground"
      : sheetEntry.status === "error"
        ? "bg-destructive"
        : "animate-pulse bg-signal"

  const badgeText =
    sheetEntry.status === "ready"
      ? "Sheet ready"
      : sheetEntry.status === "error"
        ? "Sheet error"
        : "Generating sheet"

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
      <span className={cn("size-1.5 rounded-full", dotClass)} />
      <span>{badgeText}</span>
    </span>
  )
}

/**
 * Sticky bottom action bar summarizing selected variants and background Sunburst sheet status.
 */
export function VariantGridStageActionFooter({
  characterSheetsProgress,
  onBackToSelfie,
  onConfirmCast,
  selectedCount,
}: VariantGridStageActionFooterProps) {
  return (
    <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          className="h-8 rounded-md border border-border bg-background px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          onClick={onBackToSelfie}
          type="button"
        >
          Back
        </button>

        <div className="space-y-0.5">
          <p className="text-xs font-medium text-foreground">
            {selectedCount === 0
              ? "Select one or more character variants"
              : `${selectedCount} variant${selectedCount === 1 ? "" : "s"} selected`}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {selectedCount > 0
              ? `16:9 character sheets: ${characterSheetsProgress.completed}/${characterSheetsProgress.total} ready`
              : "Selecting a variant starts its 16:9 three-panel composite sheet"}
          </p>
        </div>
      </div>

      <button
        className={cn(
          "inline-flex h-8 items-center gap-2 rounded-md px-4 text-xs font-medium transition-colors",
          selectedCount > 0
            ? "bg-foreground text-background hover:bg-foreground/85"
            : "cursor-not-allowed border border-border bg-secondary text-muted-foreground"
        )}
        disabled={selectedCount === 0}
        onClick={onConfirmCast}
        type="button"
      >
        <span>Continue to scene</span>
      </button>
    </div>
  )
}

/**
 * Individual 3:4 contact-sheet card for one of the 10 Nano Banana Pro variants.
 */
export function VariantGridStageCard({
  isSelected,
  onInspect,
  onToggleSelect,
  sheetEntry,
  variant,
}: VariantGridStageCardProps) {
  const paddedNumber = String(variant.variantNumber).padStart(2, "0")
  const isAvailable = variant.success && Boolean(variant.imageUrl)

  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-md border bg-card transition-colors",
        isSelected
          ? "border-foreground"
          : "border-border hover:border-foreground/30"
      )}
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-medium text-foreground tabular-nums">
            {paddedNumber}
          </span>
          <VariantSheetStatusBadge sheetEntry={sheetEntry} />
        </div>

        {isAvailable && variant.imageUrl && (
          <button
            aria-label={`Inspect Variant ${paddedNumber}: ${variant.label} at full resolution`}
            className="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            onClick={() =>
              onInspect({
                aspectRatio: "3:4",
                caption: `${variant.transformation} · Wardrobe: ${variant.wardrobe}`,
                prompt: variant.prompt,
                src: variant.imageUrl!,
                title: `Variant ${paddedNumber} — ${variant.label}`,
              })
            }
            type="button"
          >
            <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
          </button>
        )}
      </div>

      <div className="relative aspect-[3/4] w-full overflow-hidden bg-secondary/40">
        {isAvailable && variant.imageUrl ? (
          <Image
            alt={`Variant ${paddedNumber}: ${variant.label}`}
            className="h-full w-full object-cover"
            height={1024}
            loading={variant.variantNumber <= 5 ? "eager" : "lazy"}
            src={variant.imageUrl}
            unoptimized
            width={768}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4 text-center">
            <span className="font-mono text-xs text-destructive">
              Variant {paddedNumber} failed
            </span>
            {variant.error && (
              <p className="line-clamp-3 font-mono text-[11px] text-muted-foreground">
                {variant.error}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 border-t border-border p-3">
        <div className="space-y-1">
          <h3 className="text-xs font-medium text-foreground">
            {variant.label}
          </h3>
          <p className="line-clamp-2 text-xs text-muted-foreground">
            {variant.transformation}
          </p>
          <p className="line-clamp-1 font-mono text-[11px] text-muted-foreground">
            {variant.wardrobe}
          </p>
        </div>

        <div className="space-y-2 pt-1">
          <button
            aria-pressed={isSelected}
            className={cn(
              "inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors",
              isSelected
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-background text-foreground hover:bg-secondary"
            )}
            disabled={!isAvailable}
            onClick={() => onToggleSelect(variant)}
            type="button"
          >
            {isSelected ? (
              <>
                <Check aria-hidden="true" className="size-3.5" weight="bold" />
                <span>Selected</span>
              </>
            ) : (
              <span>Select</span>
            )}
          </button>

          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer font-mono text-[11px] select-none hover:text-foreground">
              Prompt
            </summary>
            <pre
              className="mt-2 max-h-36 overflow-y-auto rounded-sm border border-border bg-secondary/40 p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-foreground"
              tabIndex={0}
            >
              <code>{variant.prompt}</code>
            </pre>
          </details>
        </div>
      </div>
    </article>
  )
}

/**
 * Responsive 5x2 contact sheet grid for the 10 character variants.
 */
export function VariantGridStageGrid({ children }: VariantGridStageGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
      {children}
    </div>
  )
}

/**
 * Forensic Reference Read, Identity Anchor, and Coherence Note banner produced by the Casting Director agent.
 */
export function VariantGridStageIdentityBanner({
  coherenceNote,
  identityAnchor,
  referenceRead,
}: VariantGridStageIdentityBannerProps) {
  return (
    <div className="grid gap-px overflow-hidden rounded-md border border-border bg-border lg:grid-cols-3">
      <div className="space-y-1 bg-card p-4">
        <span className="font-mono text-xs text-muted-foreground">
          Reference read
        </span>
        <p className="text-xs leading-relaxed text-foreground">
          {referenceRead}
        </p>
      </div>

      <div className="space-y-1 bg-card p-4">
        <span className="font-mono text-xs text-muted-foreground">
          Identity anchor
        </span>
        <p className="text-xs leading-relaxed text-foreground">
          {identityAnchor}
        </p>
      </div>

      <div className="space-y-1 bg-card p-4">
        <span className="font-mono text-xs text-muted-foreground">
          Visual coherence
        </span>
        <p className="text-xs leading-relaxed text-foreground">
          {coherenceNote}
        </p>
      </div>
    </div>
  )
}

/**
 * Root section for Steps 2 & 3 (10 Nano Banana Pro Variants & Cast Selection).
 */
export function VariantGridStageRoot({ children }: VariantGridStageRootProps) {
  return (
    <section aria-labelledby="variants-stage-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h2
            className="text-base font-medium text-foreground"
            id="variants-stage-heading"
          >
            Select cast
          </h2>
          <p className="text-xs text-muted-foreground">
            Choose one or more character variations for your scene.
          </p>
        </div>

        <span className="font-mono text-xs text-muted-foreground">
          10 variants · 3:4
        </span>
      </div>

      {children}
    </section>
  )
}
