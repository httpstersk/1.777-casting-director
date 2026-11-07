"use client"

import { useAtom, useAtomValue } from "jotai"
import { type FormEvent, memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { DirectorBriefField } from "@/components/canvas/nodes/director-brief-field"
import { DirectorCameraField } from "@/components/canvas/nodes/director-camera-field"
import { Switch } from "@/components/ui/switch"
import { LiveDot } from "@/components/ui/live-dot"
import {
  burstRunAtom,
  directorDurationAtom,
  directorFramesAtom,
  directorPromptsOnlyAtom,
  directorRunAtom,
  shotListAtom,
} from "@/lib/atoms"
import { ProceedIcon } from "@/lib/icons"
import {
  DIRECTOR_DURATION_OPTIONS,
} from "@/lib/pipeline/constants"
import type { DirectorRun } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"
import { isRunInFlight } from "@/lib/runs"

/** Props for {@link DirectorSubmitContent}. */
interface DirectorSubmitContentProps {
  directorRun: DirectorRun | null
  isLoading: boolean
  promptsOnly: boolean
}

/** Resolves the submit button's label + icon for the loading/idle run states. */
function DirectorSubmitContent({
  directorRun,
  isLoading,
  promptsOnly,
}: DirectorSubmitContentProps) {
  if (isLoading) {
    return (
      <>
        <span>
          {directorRun?.status === "generating" ? "Rendering…" : "Directing…"}
        </span>
        <InputNode.SubmitIconBubble>
          <LiveDot label="Epic Director in progress" />
        </InputNode.SubmitIconBubble>
      </>
    )
  }

  return (
    <>
      <span>
        {promptsOnly
          ? directorRun
            ? "Re-write prompts"
            : "Write prompts"
          : directorRun
            ? "Re-direct drafts"
            : "Direct drafts"}
      </span>
      <InputNode.SubmitIconBubble>
        <ProceedIcon aria-hidden="true" />
      </InputNode.SubmitIconBubble>
    </>
  )
}

/**
 * Step 09 · Epic Director input node inside `group-director`.
 * Summarises the stills (shown in `08 · Shot List`), the clip duration, the camera
 * report read from the scene still, the optional brief, and the action that launches two Seedance 2.5 480p drafts (continuous shot and multi-shot cut).
 */
export const DirectorInputNode = memo(function DirectorInputNode() {
  const { runDirector, syncShotList } = useCanvasActions()

  const frames = useAtomValue(directorFramesAtom)
  const shots = useAtomValue(shotListAtom)
  const burstRun = useAtomValue(burstRunAtom)
  const directorRun = useAtomValue(directorRunAtom)
  const [duration, setDuration] = useAtom(directorDurationAtom)
  const [promptsOnly, setPromptsOnly] = useAtom(directorPromptsOnlyAtom)

  const sheetCount = burstRun?.inputs?.characterSheets.length ?? 0
  const isLoading = isRunInFlight(directorRun)
  const error =
    directorRun?.status === "error" ? (directorRun.error ?? null) : null
  const canRun = !isLoading && frames.length > 0 && sheetCount > 0

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runDirector()
  }

  return (
    <InputNode.Root onSubmit={handleSubmit}>
      <p
        className="rounded-field bg-secondary px-3 py-2 text-xs leading-snug text-muted-foreground tabular-nums"
        role="status"
      >
        {sheetCount === 0
          ? "Run Step 06 to unlock character sheets."
          : frames.length === 0
            ? "Pick stills in 07 · Selects. They show in 08 · Shot List."
            : `${sheetCount} sheet${sheetCount === 1 ? "" : "s"} + ${frames.length} still${frames.length === 1 ? "" : "s"} → @Image 1–${sheetCount + frames.length} · ${shots.length} shot${shots.length === 1 ? "" : "s"} planned`}
      </p>

      <fieldset className="space-y-2" disabled={isLoading}>
        <legend className="text-xs font-medium text-foreground">
          Duration
        </legend>
        <div className="grid grid-cols-3 gap-1 rounded-full bg-secondary p-1">
          {DIRECTOR_DURATION_OPTIONS.map((option) => (
            <label className="relative block" key={option}>
              <input
                checked={duration === option}
                className="peer sr-only"
                name="canvas-director-duration"
                onChange={() => {
                  setDuration(option)
                  syncShotList()
                }}
                type="radio"
                value={option}
              />
              <span
                className={cn(
                  "flex h-8 cursor-pointer items-center justify-center rounded-full text-xs tabular-nums transition-[background-color,color] duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-40",
                  duration === option
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {option}s
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <DirectorCameraField disabled={isLoading} />

      <DirectorBriefField disabled={isLoading} />

      <div className="flex items-center justify-between gap-3">
        <label className="space-y-0.5" htmlFor="canvas-director-prompts-only">
          <span className="block text-xs font-medium text-foreground">
            Prompts only
          </span>
          <span className="block text-xs leading-snug text-muted-foreground">
            Save JSON + TXT prompts, skip video generation.
          </span>
        </label>
        <Switch
          checked={promptsOnly}
          disabled={isLoading}
          id="canvas-director-prompts-only"
          onCheckedChange={setPromptsOnly}
        />
      </div>

      <div className="space-y-2.5">
        {error && <InputNode.Error>{error}</InputNode.Error>}

        <InputNode.SubmitButton disabled={!canRun}>
          <DirectorSubmitContent
            directorRun={directorRun}
            isLoading={isLoading}
            promptsOnly={promptsOnly}
          />
        </InputNode.SubmitButton>
      </div>
    </InputNode.Root>
  )
})
