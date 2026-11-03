"use client"

import {
  ArrowsOutSimple,
  Check,
  Sparkle,
  Stack,
  UserFocus,
} from "@phosphor-icons/react"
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

  const badgeClass =
    sheetEntry.status === "ready"
      ? "border-emerald-400/50 bg-emerald-950/85 text-emerald-300"
      : sheetEntry.status === "error"
        ? "border-red-400/50 bg-red-950/85 text-red-300"
        : "border-amber-400/50 bg-amber-950/85 text-amber-200"

  const badgeText =
    sheetEntry.status === "ready"
      ? "Sheet Ready"
      : sheetEntry.status === "error"
        ? "Sheet Error"
        : "Sunburst Sheet..."

  return (
    <span
      className={cn(
        "rounded-full border px-2 py-0.5 font-mono text-[10px]",
        badgeClass
      )}
    >
      {badgeText}
    </span>
  )
}

function VariantCardMedia({
  onInspect,
  paddedNumber,
  sheetEntry,
  variant,
}: {
  onInspect: (media: InspectedMediaItem) => void
  paddedNumber: string
  sheetEntry?: CharacterSheetStateEntry
  variant: FaceVariantResultItem
}) {
  if (!variant.success || !variant.imageUrl) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center">
        <span className="font-mono text-xs text-destructive">
          Variant #{paddedNumber} Failed
        </span>
        {variant.error && (
          <p className="line-clamp-3 font-mono text-[10px] text-muted-foreground">
            {variant.error}
          </p>
        )}
      </div>
    )
  }

  const imageUrl = variant.imageUrl

  return (
    <>
      <Image
        alt={`Variant ${paddedNumber}: ${variant.label}`}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        height={1024}
        loading={variant.variantNumber <= 5 ? "eager" : "lazy"}
        src={imageUrl}
        unoptimized
        width={768}
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/25 to-transparent p-2.5">
        <span className="rounded-xs bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
          #{paddedNumber}
        </span>
        <VariantSheetStatusBadge sheetEntry={sheetEntry} />
      </div>

      <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
        <button
          aria-label={`Inspect Variant ${paddedNumber}: ${variant.label} at full resolution`}
          className="flex size-7 items-center justify-center rounded-md border border-white/20 bg-black/70 text-white backdrop-blur-xs transition-colors hover:bg-black/90"
          onClick={() =>
            onInspect({
              aspectRatio: "3:4",
              caption: `${variant.transformation} · Wardrobe: ${variant.wardrobe}`,
              prompt: variant.prompt,
              src: imageUrl,
              title: `Variant #${paddedNumber} — ${variant.label}`,
            })
          }
          type="button"
        >
          <ArrowsOutSimple aria-hidden="true" className="size-3.5" />
        </button>
      </div>
    </>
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
    <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card/95 px-5 py-3.5 shadow-lg backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-4">
        <button
          className="rounded-md border border-border px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
          onClick={onBackToSelfie}
          type="button"
        >
          ← Re-cast Selfie
        </button>

        <div className="space-y-0.5">
          <p className="text-xs font-medium text-foreground">
            {selectedCount === 0
              ? "Select one or more character variants you like best"
              : `${selectedCount} character variant${selectedCount === 1 ? "" : "s"} selected for the scene`}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {selectedCount > 0
              ? `GPT Image 2.5 Sunburst 16:9 character sheets generating in background (${characterSheetsProgress.completed}/${characterSheetsProgress.total} ready)`
              : "Selecting a variant immediately starts its 16:9 Three-Panel Body Composite sheet in the background"}
          </p>
        </div>
      </div>

      <button
        className={cn(
          "inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition-all",
          selectedCount > 0
            ? "bg-foreground text-background shadow-xs hover:opacity-90"
            : "cursor-not-allowed bg-muted text-muted-foreground"
        )}
        disabled={selectedCount === 0}
        onClick={onConfirmCast}
        type="button"
      >
        <Stack aria-hidden="true" className="size-4" />
        <span>Confirm Cast &amp; Upload Scene Still →</span>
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
        "group flex flex-col overflow-hidden rounded-lg border transition-all",
        isSelected
          ? "border-foreground bg-card ring-2 ring-foreground/20"
          : "border-border/70 bg-card/50 hover:border-foreground/35"
      )}
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-muted/30">
        <VariantCardMedia
          onInspect={onInspect}
          paddedNumber={paddedNumber}
          sheetEntry={sheetEntry}
          variant={variant}
        />
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold tracking-tight text-foreground">
            {variant.label}
          </h3>
          <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
            {variant.transformation}
          </p>
          <p className="line-clamp-1 font-mono text-[10px] text-muted-foreground/80">
            Wardrobe: {variant.wardrobe}
          </p>
        </div>

        <div className="space-y-2 pt-1">
          <button
            aria-pressed={isSelected}
            className={cn(
              "inline-flex w-full items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-medium transition-colors",
              isSelected
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-background text-foreground hover:border-foreground/40 hover:bg-muted/40"
            )}
            disabled={!isAvailable}
            onClick={() => onToggleSelect(variant)}
            type="button"
          >
            {isSelected ? (
              <>
                <Check aria-hidden="true" className="size-3.5" weight="bold" />
                <span>Selected for Cast</span>
              </>
            ) : (
              <span>Select Variant #{paddedNumber}</span>
            )}
          </button>

          <details className="group/details text-[11px] text-muted-foreground">
            <summary className="cursor-pointer font-mono text-[10px] tracking-wider uppercase select-none hover:text-foreground">
              Nano Banana Pro Prompt
            </summary>
            <pre
              className="mt-2 max-h-36 overflow-y-auto rounded-xs border border-border/60 bg-muted/30 p-2 font-mono text-[10px] leading-relaxed whitespace-pre-wrap text-foreground/85"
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
    <div className="grid gap-3 rounded-xl border border-border/80 bg-muted/20 p-4 lg:grid-cols-3">
      <div className="space-y-1">
        <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
          1. FORENSIC REFERENCE READ
        </span>
        <p className="text-xs leading-relaxed text-foreground/90">
          {referenceRead}
        </p>
      </div>

      <div className="space-y-1 border-t border-border/60 pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
        <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
          2. VERBATIM IDENTITY ANCHOR (LOCKED)
        </span>
        <p className="text-xs leading-relaxed text-foreground/90">
          {identityAnchor}
        </p>
      </div>

      <div className="space-y-1 border-t border-border/60 pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
        <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
          3. SHARED COHERENCE &amp; FILM LOOK
        </span>
        <p className="text-xs leading-relaxed text-foreground/90">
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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/60 pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 font-mono text-xs tracking-[0.18em] text-muted-foreground uppercase">
            <UserFocus aria-hidden="true" className="size-4" />
            <span>STEP 02 &amp; 03 — FACE VARIATION CASTING DIRECTOR</span>
          </div>
          <h2
            className="text-[clamp(1.25rem,1rem+1vw,1.75rem)] font-medium tracking-tight text-foreground"
            id="variants-stage-heading"
          >
            Select the character variants for your scene
          </h2>
        </div>

        <div className="inline-flex items-center gap-2 rounded-md border border-border/70 bg-muted/30 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
          <Sparkle aria-hidden="true" className="size-3.5" />
          <span>10 × Nano Banana Pro (3:4 · 2K)</span>
        </div>
      </div>

      {children}
    </section>
  )
}
