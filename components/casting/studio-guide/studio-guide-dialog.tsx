"use client"

import { useQuery } from "@tanstack/react-query"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { memo, useId, useRef, useState } from "react"

import { StepAction } from "@/components/canvas/step-action/step-action"
import { MediaProviderLogo } from "@/components/canvas/top-bar/provider-logos"
import { usePipelineCounts } from "@/components/canvas/use-pipeline-counts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Switch } from "@/components/ui/switch"
import { useMountEffect } from "@/hooks/use-mount-effect"
import { providerKeysQueryOptions } from "@/lib/api/casting-api"
import {
  canvasHintsVisibleAtom,
  type CanvasStepId,
  effectiveImageModelAtom,
  effectiveVideoModelAtom,
  mediaProviderAtom,
  providerCapabilitiesAtom,
  providerKeyPopoverOpenAtom,
  studioGuideModeAtom,
  studioGuideOpenAtom,
} from "@/lib/atoms"
import {
  ORDERED_STEP_HINTS,
  resolveRecommendedNextStepId,
  resolveStepLiveHint,
  STEP_HINTS,
} from "@/lib/canvas/step-hints"
import {
  canSkipToSheets,
  resolveStepGroupStatus,
} from "@/lib/canvas/step-status"
import { CloseIcon, NextStepIcon, ProceedIcon, SkipIcon } from "@/lib/icons"
import {
  resolveImageModelOption,
  resolveVideoModelOption,
} from "@/lib/pipeline/constants"
import { MEDIA_PROVIDERS } from "@/lib/pipeline/providers/provider-ids"
import {
  STUDIO_OVERVIEW_STAGES,
  STUDIO_QUICK_NOTES,
  STUDIO_SHORTCUT_GROUPS,
  type StudioGuideMode,
  writeStudioGuideRecord,
} from "@/lib/studio-guide"
import { cn } from "@/lib/utils"

type GuideTab = "overview" | "shortcuts" | "steps"

const GUIDE_TAB_OPTIONS: readonly { label: string; value: GuideTab }[] = [
  { label: "Overview", value: "overview" },
  { label: "Steps (01–11)", value: "steps" },
  { label: "Shortcuts", value: "shortcuts" },
]

/** Props for {@link StudioGuideDialog}. */
export interface StudioGuideDialogProps {
  /** Smoothly pans & zooms the canvas to a selected pipeline step. */
  onFocusStep: (stepId: CanvasStepId) => void
}

function resolveHeadingCopy(mode: StudioGuideMode): {
  subtitle: string
  title: string
} {
  switch (mode) {
    case "first-time":
      return {
        subtitle:
          "Turn a portrait and a location still into a cast, multi-camera coverage, and a directed short.",
        title: "Welcome to Casting Director",
      }
    case "returning":
      return {
        subtitle:
          "Here is how the 11-step canvas flows and where your current thread sits.",
        title: "Welcome back — quick refresher",
      }
    case "manual":
      return {
        subtitle:
          "How the 11-step pipeline connects, plus on-canvas hints and keyboard shortcuts.",
        title: "Studio guide",
      }
  }
}

/** Tests whether a pointer event landed outside the dialog's bounding box. */
function isOutsideDialog(
  event: PointerEvent,
  dialog: HTMLDialogElement
): boolean {
  const rect = dialog.getBoundingClientRect()
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
}

interface StudioGuideModalBodyProps {
  mode: StudioGuideMode
  onClose: () => void
  onFocusStep: (stepId: CanvasStepId) => void
}

/**
 * Mounted only while the Studio Guide is open, so `showModal()` and its
 * light-dismiss fallback live cleanly inside a single `useMountEffect`.
 */
function StudioGuideModalBody({
  mode,
  onClose,
  onFocusStep,
}: StudioGuideModalBodyProps) {
  const counts = usePipelineCounts()
  const { data: keyStatuses } = useQuery(providerKeysQueryOptions())
  const provider = useAtomValue(mediaProviderAtom)
  const providerInfo = MEDIA_PROVIDERS[provider]
  const capabilities = useAtomValue(providerCapabilitiesAtom)
  const [hintsVisible, setHintsVisible] = useAtom(canvasHintsVisibleAtom)
  const imageModel = useAtomValue(effectiveImageModelAtom)
  const videoModel = useAtomValue(effectiveVideoModelAtom)
  const setProviderKeyPopoverOpen = useSetAtom(providerKeyPopoverOpenAtom)
  const activeImageModelLabel = resolveImageModelOption(imageModel).longLabel
  const activeVideoModelLabel = resolveVideoModelOption(videoModel).longLabel
  const [tab, setTab] = useState<GuideTab>("overview")
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const titleId = useId()
  const hintsSwitchId = useId()

  const isProviderKeyMissing =
    keyStatuses !== undefined && !keyStatuses[provider].available
  const nextStepId = resolveRecommendedNextStepId(counts)
  const nextStepHint = STEP_HINTS[nextStepId]
  const showSkipToSheets = mode === "first-time" && canSkipToSheets(counts)
  const { subtitle, title } = resolveHeadingCopy(mode)

  const primaryActionLabel =
    mode === "first-time" && nextStepId === "reference"
      ? `Start at ${nextStepHint.code}—${nextStepHint.title}`
      : mode === "returning"
        ? `Continue at ${nextStepHint.code}—${nextStepHint.title}`
        : `Go to ${nextStepHint.code}—${nextStepHint.title}`

  useMountEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (!dialog.open) {
      dialog.showModal()
    }

    const handleNativeClose = () => {
      dialog.returnValue = ""
      onClose()
    }
    dialog.addEventListener("close", handleNativeClose)

    // Progressive fallback for browsers without native `<dialog closedby="any">`.
    let cleanupBackdropFallback: (() => void) | undefined
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false
      const handlePointerDown = (event: PointerEvent) => {
        pressedOutside = isOutsideDialog(event, dialog)
      }
      const handlePointerUp = (event: PointerEvent) => {
        if (pressedOutside && isOutsideDialog(event, dialog)) {
          dialog.close()
        }
        pressedOutside = false
      }
      dialog.addEventListener("pointerdown", handlePointerDown)
      dialog.addEventListener("pointerup", handlePointerUp)
      cleanupBackdropFallback = () => {
        dialog.removeEventListener("pointerdown", handlePointerDown)
        dialog.removeEventListener("pointerup", handlePointerUp)
      }
    }

    return () => {
      dialog.removeEventListener("close", handleNativeClose)
      cleanupBackdropFallback?.()
      if (dialog.open) {
        dialog.close()
      }
    }
  })

  function closeAndFocus(stepId: CanvasStepId) {
    dialogRef.current?.close()
    onClose()
    onFocusStep(stepId)
  }

  function handleDismiss() {
    dialogRef.current?.close()
    onClose()
  }

  function handleOpenProviderKeySettings() {
    dialogRef.current?.close()
    onClose()
    setProviderKeyPopoverOpen(true)
  }

  return (
    <dialog
      aria-labelledby={titleId}
      className="studio-dialog fixed inset-0 m-auto max-h-[min(86dvh,42rem)] w-[min(42rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-group bg-popover p-0 text-xs text-popover-foreground outline-none"
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {/* Header */}
      <div className="flex shrink-0 flex-col gap-3 p-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1
              className="text-xs font-medium text-foreground"
              id={titleId}
            >
              {title}
            </h1>
            <p className="text-xs leading-5 text-muted-foreground">
              {subtitle}
            </p>
          </div>

          <Button
            aria-label="Close studio guide"
            onClick={handleDismiss}
            size="icon-sm"
            type="button"
            variant="secondary"
          >
            <CloseIcon aria-hidden="true" />
          </Button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <SegmentedControl
            aria-label="Studio guide sections"
            onValueChange={(value) => setTab(value as GuideTab)}
            options={GUIDE_TAB_OPTIONS}
            size="sm"
            value={tab}
            variant="surface"
          />

          <span className="hidden text-xs text-muted-foreground sm:inline">
            Press <kbd className="rounded-inset bg-secondary px-1.5 py-0.5 font-mono text-foreground">?</kbd> anytime
          </span>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {tab === "overview" && (
          <div className="space-y-3">
            {isProviderKeyMissing && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-tile bg-raised p-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <MediaProviderLogo provider={provider} />
                    <span>Connect your {providerInfo.label} {providerInfo.keyLabel}</span>
                  </p>
                  <p className="text-xs leading-5 text-muted-foreground">
                    Portraits, character sheets, 3D previz meshes, bursts, and
                    directed videos run on {providerInfo.label}. Paste your key locally or set{" "}
                    <code className="font-mono text-foreground/85">
                      {providerInfo.envVars[0]}
                    </code>{" "}
                    in{" "}
                    <code className="font-mono text-foreground/85">
                      .env.local
                    </code>
                    .
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <a
                    className="focus-ring inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    href={providerInfo.keysUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <span>Get a key</span>
                    <ProceedIcon aria-hidden="true" className="size-3" />
                  </a>
                  <Button
                    onClick={handleOpenProviderKeySettings}
                    size="sm"
                    type="button"
                  >
                    Add {providerInfo.label} key
                  </Button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {STUDIO_OVERVIEW_STAGES.map((stage) => (
                <button
                  className="focus-ring flex flex-col gap-1.5 rounded-tile bg-secondary p-3 text-left transition-colors hover:bg-accent"
                  key={stage.title}
                  onClick={() => closeAndFocus(stage.focusStepId)}
                  type="button"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">
                      <span className="text-muted-foreground tabular-nums">
                        {stage.range}—
                      </span>
                      {stage.title}
                    </span>
                    <NextStepIcon
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-muted-foreground"
                    />
                  </div>
                  <p className="text-xs leading-5 text-muted-foreground">
                    {stage.description}
                  </p>
                </button>
              ))}
            </div>

            <div className="space-y-2.5 rounded-tile bg-secondary p-3">
              <h2 className="text-xs font-medium text-foreground">
                Good to know
              </h2>
              <ul className="space-y-2" role="list">
                {STUDIO_QUICK_NOTES.map((note) => (
                  <li
                    className="space-y-0.5 text-xs leading-5"
                    key={note.title}
                  >
                    <p className="font-medium text-foreground">{note.title}</p>
                    <p className="text-muted-foreground">{note.detail}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-secondary/60 px-3 py-2.5 text-xs text-muted-foreground">
              <a
                className="focus-ring inline-flex items-center gap-1.5 rounded-full font-medium text-foreground transition-opacity hover:opacity-80"
                href={providerInfo.homeUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                <MediaProviderLogo provider={provider} />
                <span>Powered by {providerInfo.label}</span>
                <ProceedIcon
                  aria-hidden="true"
                  className="size-3 text-muted-foreground"
                />
              </a>
              <span>
                {[
                  activeImageModelLabel,
                  capabilities.voiceDesign ? "Seed Audio 1.5" : null,
                  capabilities.previzMesh ? "Hunyuan3D v3" : null,
                  activeVideoModelLabel,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
          </div>
        )}

        {tab === "steps" && (
          <ol className="space-y-2" role="list">
            {ORDERED_STEP_HINTS.map((hint) => {
              const status = resolveStepGroupStatus(hint.stepId, counts)
              const liveHint = resolveStepLiveHint(hint.stepId, counts)
              const isNext = hint.stepId === nextStepId

              return (
                <li key={hint.stepId}>
                  <button
                    className={cn(
                      "focus-ring flex w-full flex-col gap-1 rounded-tile p-3 text-left transition-colors",
                      isNext
                        ? "bg-raised hover:bg-accent"
                        : "bg-secondary hover:bg-accent"
                    )}
                    onClick={() => closeAndFocus(hint.stepId)}
                    type="button"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-xs font-medium text-foreground">
                          <span className="text-muted-foreground tabular-nums">
                            {hint.code}—
                          </span>
                          {hint.title}
                        </span>
                        <Badge variant={isNext ? "solid" : "quiet"}>
                          {isNext ? "Up next" : hint.requirement}
                        </Badge>
                        {status.statusPill && (
                          <Badge variant="plain">{status.statusPill}</Badge>
                        )}
                      </div>

                      <kbd className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-inset bg-card px-1.5 font-mono text-xs text-muted-foreground">
                        {hint.shortcut}
                      </kbd>
                    </div>

                    <p className="text-xs leading-5 text-muted-foreground">
                      {liveHint}
                    </p>
                  </button>
                </li>
              )
            })}
          </ol>
        )}

        {tab === "shortcuts" && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {STUDIO_SHORTCUT_GROUPS.map((group) => (
              <section
                className="space-y-2 rounded-tile bg-secondary p-3"
                key={group.title}
              >
                <h2 className="text-xs font-medium text-foreground">
                  {group.title}
                </h2>
                <ul className="space-y-1.5" role="list">
                  {group.items.map((item) => (
                    <li
                      className="flex items-center justify-between gap-2 text-xs"
                      key={item.action}
                    >
                      <span className="text-muted-foreground">
                        {item.action}
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        {item.keys.map((keyLabel) => (
                          <kbd
                            className="inline-flex h-5 min-w-5 items-center justify-center rounded-inset bg-raised px-1.5 font-mono text-xs text-foreground"
                            key={keyLabel}
                          >
                            {keyLabel}
                          </kbd>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-secondary/50 px-4 py-3">
        <label
          className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground"
          htmlFor={hintsSwitchId}
        >
          <Switch
            checked={hintsVisible}
            id={hintsSwitchId}
            onCheckedChange={setHintsVisible}
          />
          <span>Show hints above steps on canvas</span>
        </label>

        <div className="ml-auto flex items-center gap-2">
          {showSkipToSheets && (
            <Button
              onClick={() => closeAndFocus("sheets")}
              size="sm"
              type="button"
              variant="secondary"
            >
              <SkipIcon aria-hidden="true" />
              <span>Skip to 04—Sheets</span>
            </Button>
          )}

          <StepAction
            autoFocus
            icon={<ProceedIcon aria-hidden="true" />}
            onClick={() => closeAndFocus(nextStepId)}
            size="compact"
          >
            {primaryActionLabel}
          </StepAction>
        </div>
      </div>
    </dialog>
  )
}

/**
 * Modal Studio Guide for first-time visitors, users returning after a long
 * break, or anyone opening help from the HUD dock or `?` hotkey.
 */
export const StudioGuideDialog = memo(function StudioGuideDialog({
  onFocusStep,
}: StudioGuideDialogProps) {
  const [isOpen, setIsOpen] = useAtom(studioGuideOpenAtom)
  const mode = useAtomValue(studioGuideModeAtom)

  function handleClose() {
    setIsOpen(false)
    writeStudioGuideRecord({
      dismissedWelcome: true,
      lastSeenAt: Date.now(),
    })
  }

  if (!isOpen) return null

  return (
    <StudioGuideModalBody
      mode={mode}
      onClose={handleClose}
      onFocusStep={onFocusStep}
    />
  )
})
