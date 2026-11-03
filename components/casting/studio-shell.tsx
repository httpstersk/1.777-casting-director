"use client"

import {
  ArrowsCounterClockwise,
  Camera,
  Check,
  FilmSlate,
  Plus,
  Stack,
  UserFocus,
  VideoCamera,
} from "@phosphor-icons/react"
import type { CSSProperties, ReactNode } from "react"

import { Separator } from "@/components/ui/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import type { CharacterSheetsProgress } from "@/lib/atoms"
import type { WorkflowStage } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Props for {@link StudioShellHeader}. */
export interface StudioShellHeaderProps {
  /** Progress metrics for background GPT Image 2.5 Sunburst character sheets. */
  characterSheetsProgress: CharacterSheetsProgress
  /** Whether the user can navigate to the Burst Monitor stage. */
  hasBurstResult: boolean
  /** Whether the user can navigate to the Variants stage. */
  hasCastingResult: boolean
  /** Number of currently selected character variants. */
  selectedCount: number
  /** Current active stage in the studio workflow. */
  stage: WorkflowStage
  /** Callback to create a new casting thread. */
  onCreateThread: () => void
  /** Callback to reset the active studio thread. */
  onReset: () => void
  /** Callback to switch between unlocked workflow stages. */
  onSelectStage: (stage: WorkflowStage) => void
}

/** Props for {@link StudioShellMain}. */
export interface StudioShellMainProps {
  /** Active stage content rendered inside the main studio viewport. */
  children: ReactNode
}

/** Props for {@link StudioShellRoot}. */
export interface StudioShellRootProps {
  /** Studio shell sub-components (Header, Main, StatusFooter). */
  children: ReactNode
  /** Collapsible shadcn thread history sidebar rendered beside the main inset. */
  sidebar?: ReactNode
}

/** Props for {@link StudioShellStageIndicator}. */
export interface StudioShellStageIndicatorProps {
  /** Whether the burst videos have been generated. */
  hasBurstResult: boolean
  /** Whether the 10 casting variants have been generated. */
  hasCastingResult: boolean
  /** Number of selected variants. */
  selectedCount: number
  /** Currently active workflow stage. */
  stage: WorkflowStage
  /** Callback invoked when the user clicks an unlocked step pill. */
  onSelectStage: (stage: WorkflowStage) => void
}

/** Props for {@link StudioShellStatusFooter}. */
export interface StudioShellStatusFooterProps {
  /** Progress metrics for background character sheets. */
  characterSheetsProgress: CharacterSheetsProgress
  /** Number of selected character variants. */
  selectedCount: number
}

const STAGE_STEPS: ReadonlyArray<{
  code: string
  id: WorkflowStage
  label: string
}> = [
  {
    code: "01",
    id: "selfie",
    label: "Selfie & Identity Read",
  },
  {
    code: "02",
    id: "variants",
    label: "10-Variant Casting Grid",
  },
  {
    code: "03",
    id: "scene",
    label: "Scene Still & Sunburst Sheets",
  },
  {
    code: "04",
    id: "burst",
    label: "6× 5s Burst Monitors",
  },
]

const SIDEBAR_STYLE: CSSProperties = {
  "--sidebar-width": "18.5rem",
} as CSSProperties

/**
 * Top studio navigation bar with sidebar trigger, brand mark, 4-stage pipeline
 * switcher, live background character-sheet status pill, and thread controls.
 */
export function StudioShellHeader({
  characterSheetsProgress,
  hasBurstResult,
  hasCastingResult,
  onCreateThread,
  onReset,
  onSelectStage,
  selectedCount,
  stage,
}: StudioShellHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <div className="flex items-center gap-3">
          <SidebarTrigger
            aria-label="Toggle thread history sidebar"
            className="-ml-1 text-muted-foreground hover:text-foreground"
          />
          <Separator className="h-5" orientation="vertical" />

          <div className="flex items-center gap-3">
            <div className="flex size-8 items-center justify-center rounded-md border border-border bg-muted/40 text-foreground">
              <FilmSlate
                aria-hidden="true"
                className="size-4"
                weight="duotone"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] tracking-[0.22em] text-muted-foreground uppercase">
                  1.777 STUDIO
                </span>
                <span className="h-1 w-1 rounded-full bg-amber-500/80" />
                <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
                  AI SDK v7 · FAL
                </span>
              </div>
              <h1 className="text-sm font-medium tracking-tight text-foreground">
                Casting &amp; Burst Shooting Director
              </h1>
            </div>
          </div>
        </div>

        <StudioShellStageIndicator
          hasBurstResult={hasBurstResult}
          hasCastingResult={hasCastingResult}
          onSelectStage={onSelectStage}
          selectedCount={selectedCount}
          stage={stage}
        />

        <div className="flex items-center gap-2">
          {characterSheetsProgress.total > 0 && (
            <div
              aria-live="polite"
              className={cn(
                "hidden items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] tabular-nums sm:flex",
                characterSheetsProgress.isAllReady
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                  : characterSheetsProgress.errored > 0
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                    : "border-border bg-muted/50 text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  characterSheetsProgress.isAllReady
                    ? "bg-emerald-400"
                    : "animate-pulse bg-amber-400"
                )}
              />
              <span>
                Sheets {characterSheetsProgress.completed}/
                {characterSheetsProgress.total}
              </span>
            </div>
          )}

          <button
            aria-label="Start new casting thread"
            className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-muted/35 px-2.5 py-1.5 font-mono text-[11px] text-foreground transition-colors hover:border-foreground/30 hover:bg-muted/70"
            onClick={onCreateThread}
            type="button"
          >
            <Plus aria-hidden="true" className="size-3.5" weight="bold" />
            <span>New Thread</span>
          </button>

          <button
            aria-label="Reset current thread"
            className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-background px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
            onClick={onReset}
            type="button"
          >
            <ArrowsCounterClockwise aria-hidden="true" className="size-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </header>
  )
}

/**
 * Main responsive container for the active casting or burst stage.
 */
export function StudioShellMain({ children }: StudioShellMainProps) {
  return (
    <main className="@container mx-auto w-full max-w-[1440px] flex-1 px-5 py-8 sm:px-8">
      {children}
    </main>
  )
}

/**
 * Root full-viewport studio shell wrapping the shadcn `SidebarProvider`,
 * thread history sidebar, and `SidebarInset` workspace.
 */
export function StudioShellRoot({ children, sidebar }: StudioShellRootProps) {
  return (
    <SidebarProvider
      className="bg-background text-foreground selection:bg-foreground selection:text-background"
      defaultOpen={true}
      style={SIDEBAR_STYLE}
    >
      {sidebar}
      <SidebarInset className="flex min-h-dvh flex-col">
        {children}
      </SidebarInset>
    </SidebarProvider>
  )
}

/**
 * Interactive 4-stage pipeline progress bar allowing navigation between unlocked steps.
 */
export function StudioShellStageIndicator({
  hasBurstResult,
  hasCastingResult,
  onSelectStage,
  selectedCount,
  stage,
}: StudioShellStageIndicatorProps) {
  function isStageUnlocked(target: WorkflowStage): boolean {
    if (target === "selfie") return true
    if (target === "variants") return hasCastingResult
    if (target === "scene") return hasCastingResult && selectedCount > 0
    return hasBurstResult
  }

  function isStageCompleted(target: WorkflowStage): boolean {
    if (target === "selfie") return hasCastingResult
    if (target === "variants") return hasCastingResult && selectedCount > 0
    return hasBurstResult
  }

  return (
    <nav aria-label="Production pipeline stages">
      <ol className="flex flex-wrap items-center gap-1.5">
        {STAGE_STEPS.map((step) => {
          const isActive = stage === step.id
          const unlocked = isStageUnlocked(step.id)
          const completed = isStageCompleted(step.id)

          return (
            <li key={step.id}>
              <button
                aria-current={isActive ? "step" : undefined}
                className={cn(
                  "group flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors",
                  isActive
                    ? "border-foreground/40 bg-foreground text-background shadow-xs"
                    : unlocked
                      ? "border-border/70 bg-muted/30 text-foreground/85 hover:border-foreground/30 hover:bg-muted/60"
                      : "cursor-not-allowed border-border/40 bg-transparent text-muted-foreground/45"
                )}
                disabled={!unlocked}
                onClick={() => onSelectStage(step.id)}
                type="button"
              >
                <span
                  className={cn(
                    "flex size-4 items-center justify-center rounded-xs font-mono text-[10px]",
                    isActive
                      ? "bg-background/15 text-background"
                      : completed
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-muted text-muted-foreground"
                  )}
                >
                  {completed && !isActive ? (
                    <Check
                      aria-hidden="true"
                      className="size-2.5"
                      weight="bold"
                    />
                  ) : (
                    step.code
                  )}
                </span>
                <span className="text-xs font-medium tracking-tight">
                  {step.label}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/**
 * Minimalist studio telemetry footer showing active model stack and hotkey hints.
 */
export function StudioShellStatusFooter({
  characterSheetsProgress,
  selectedCount,
}: StudioShellStatusFooterProps) {
  return (
    <footer className="border-t border-border/60 bg-background/60 px-5 py-3 sm:px-8">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <UserFocus aria-hidden="true" className="size-3.5" />
            <span>Step 2: fal-ai/nano-banana-pro/edit</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Stack aria-hidden="true" className="size-3.5" />
            <span>
              Step 5: openai/gpt-image-2.5/sunburst/edit (16:9 Triptych)
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <VideoCamera aria-hidden="true" className="size-3.5" />
            <span>
              Step 6: bytedance/seedance-2.5/reference-to-video (Draft)
            </span>
          </span>
        </div>

        <div className="flex items-center gap-4 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <Camera aria-hidden="true" className="size-3.5" />
            <span>
              Selected Cast: {selectedCount} · Sheets Ready:{" "}
              {characterSheetsProgress.completed}/
              {characterSheetsProgress.total}
            </span>
          </span>
          <span className="hidden md:inline">[⌘B] Sidebar · [D] Theme</span>
        </div>
      </div>
    </footer>
  )
}
