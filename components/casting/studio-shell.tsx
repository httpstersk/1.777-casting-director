"use client"

import { ArrowsCounterClockwise, Check, Plus } from "@phosphor-icons/react"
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
    label: "Portrait",
  },
  {
    code: "02",
    id: "variants",
    label: "Cast",
  },
  {
    code: "03",
    id: "scene",
    label: "Scene",
  },
  {
    code: "04",
    id: "burst",
    label: "Bursts",
  },
]

const SIDEBAR_STYLE: CSSProperties = {
  "--sidebar-width": "17.5rem",
} as CSSProperties

/**
 * Top studio navigation bar with sidebar trigger, 4-stage pipeline switcher,
 * live background character-sheet status indicator, and thread controls.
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
    <header className="sticky top-0 z-30 border-b border-border bg-background">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-2.5 sm:px-8">
        <div className="flex items-center gap-3">
          <SidebarTrigger
            aria-label="Toggle thread history sidebar"
            className="-ml-1 text-muted-foreground hover:text-foreground"
          />
          <Separator className="h-4" orientation="vertical" />
          <StudioShellStageIndicator
            hasBurstResult={hasBurstResult}
            hasCastingResult={hasCastingResult}
            onSelectStage={onSelectStage}
            selectedCount={selectedCount}
            stage={stage}
          />
        </div>

        <div className="flex items-center gap-2">
          {characterSheetsProgress.total > 0 && (
            <div
              aria-live="polite"
              className="hidden items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1 font-mono text-xs text-foreground tabular-nums sm:flex"
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  characterSheetsProgress.isAllReady
                    ? "bg-foreground"
                    : characterSheetsProgress.errored > 0
                      ? "bg-destructive"
                      : "animate-pulse bg-signal"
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
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs text-foreground transition-colors hover:bg-secondary"
            onClick={onCreateThread}
            type="button"
          >
            <Plus aria-hidden="true" className="size-3.5" />
            <span>New</span>
          </button>

          <button
            aria-label="Reset current thread"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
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
      <ol className="flex flex-wrap items-center gap-1">
        {STAGE_STEPS.map((step) => {
          const isActive = stage === step.id
          const unlocked = isStageUnlocked(step.id)
          const completed = isStageCompleted(step.id)

          return (
            <li key={step.id}>
              <button
                aria-current={isActive ? "step" : undefined}
                className={cn(
                  "flex h-8 items-center gap-2 rounded-md border px-2.5 text-left text-xs transition-colors",
                  isActive
                    ? "border-foreground bg-foreground text-background"
                    : unlocked
                      ? "border-transparent bg-transparent text-foreground hover:bg-secondary"
                      : "cursor-not-allowed border-transparent bg-transparent text-muted-foreground/45"
                )}
                disabled={!unlocked}
                onClick={() => onSelectStage(step.id)}
                type="button"
              >
                <span
                  className={cn(
                    "flex items-center justify-center font-mono text-[11px] tabular-nums",
                    isActive
                      ? "text-background/75"
                      : completed
                        ? "text-signal"
                        : "text-muted-foreground"
                  )}
                >
                  {completed && !isActive ? (
                    <Check
                      aria-hidden="true"
                      className="size-3"
                      weight="bold"
                    />
                  ) : (
                    step.code
                  )}
                </span>
                <span className="font-medium">{step.label}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/**
 * Minimal studio status footer showing active model pipeline and keyboard shortcuts.
 */
export function StudioShellStatusFooter({
  characterSheetsProgress,
  selectedCount,
}: StudioShellStatusFooterProps) {
  return (
    <footer className="border-t border-border bg-background px-5 py-2.5 sm:px-8">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 font-mono text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <span>Nano Banana Pro</span>
          <span aria-hidden="true">·</span>
          <span>GPT Image 2.5 Sunburst</span>
          <span aria-hidden="true">·</span>
          <span>Seedance 2.5</span>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <span>
            Cast {selectedCount} · Sheets {characterSheetsProgress.completed}/
            {characterSheetsProgress.total}
          </span>
          <span aria-hidden="true" className="hidden md:inline">
            ·
          </span>
          <span className="hidden md:inline">⌘B Sidebar · D Theme</span>
        </div>
      </div>
    </footer>
  )
}
