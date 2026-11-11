"use client"

import { useAtom, useAtomValue } from "jotai"
import { type FormEvent, memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { DirectorBriefField } from "@/components/canvas/nodes/director-brief-field"
import { DirectorCameraField } from "@/components/canvas/nodes/director-camera-field"
import { Spinner } from "@/components/ui/spinner"
import {
  burstRunAtom,
  directorDurationAtom,
  directorFramesAtom,
  directorPromptsOnlyAtom,
  directorRunAtom,
  isStoryboardDisabledAtom,
  shotListAtom,
} from "@/lib/atoms"
import { CheckIcon, ProceedIcon } from "@/lib/icons"
import { DIRECTOR_DURATION_OPTIONS } from "@/lib/pipeline/constants"
import type { DirectorRun } from "@/lib/pipeline/types"
import { isRunInFlight } from "@/lib/runs"
import { cn } from "@/lib/utils"

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`
}

/** Small round tick: filled when ready, an empty tonal disc when not. */
function ReadyTick({ ready }: { ready: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-full",
        ready ? "bg-primary text-primary-foreground" : "bg-accent"
      )}
    >
      {ready && <CheckIcon aria-hidden="true" className="size-2.5" />}
    </span>
  )
}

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
        <span className="text-shimmer">
          {directorRun?.status === "generating" ? "Rendering…" : "Directing…"}
        </span>
        <InputNode.SubmitIconBubble isLoading>
          <Spinner label="Epic Director in progress" size="sm" />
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
 * Step 10 · Epic Director input node inside `group-director`.
 * Built as a composer: readiness chips at the top, a collapsible single-line
 * camera summary, and a tall hero brief editor with the clip duration and
 * prompts-only toggle docked inside its bottom toolbar.
 */
export const DirectorInputNode = memo(function DirectorInputNode() {
  const { runDirector, syncShotList } = useCanvasActions()

  const frames = useAtomValue(directorFramesAtom)
  const shots = useAtomValue(shotListAtom)
  const isStoryboardDisabled = useAtomValue(isStoryboardDisabledAtom)
  const burstRun = useAtomValue(burstRunAtom)
  const directorRun = useAtomValue(directorRunAtom)
  const [duration, setDuration] = useAtom(directorDurationAtom)
  const [promptsOnly, setPromptsOnly] = useAtom(directorPromptsOnlyAtom)

  const sheetCount = burstRun?.inputs?.characterSheets.length ?? 0
  const isLoading = isRunInFlight(directorRun)
  const error =
    directorRun?.status === "error" ? (directorRun.error ?? null) : null
  const canRun = !isLoading && frames.length > 0 && sheetCount > 0

  const chips = [
    { label: plural(sheetCount, "sheet"), ready: sheetCount > 0 },
    { label: plural(frames.length, "still"), ready: frames.length > 0 },
    ...(isStoryboardDisabled
      ? []
      : [{ label: plural(shots.length, "shot"), ready: shots.length > 0 }]),
  ]

  const hint = isStoryboardDisabled
    ? "A brief is written, so 09 · Shot List is skipped."
    : sheetCount === 0
      ? "Run 07 · Bursts to unlock character sheets."
      : frames.length === 0
        ? "Pick stills in 08 · Selects. They show in 09 · Shot List."
        : `References map to @Image 1–${sheetCount + frames.length}.`

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runDirector()
  }

  return (
    <InputNode.Root onSubmit={handleSubmit}>
      <div className="space-y-2" role="status">
        <div className="flex gap-1.5">
          {chips.map((chip) => (
            <span
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full bg-secondary pr-3 pl-1.5 text-xs font-medium tabular-nums",
                chip.ready ? "text-foreground" : "text-muted-foreground"
              )}
              key={chip.label}
            >
              <ReadyTick ready={chip.ready} />
              {chip.label}
            </span>
          ))}
        </div>
        <p className="px-1 text-xs text-muted-foreground">{hint}</p>
      </div>

      <DirectorCameraField disabled={isLoading} />

      <div className="flex min-h-0 flex-1 flex-col rounded-tile bg-raised has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
        <DirectorBriefField disabled={isLoading} />

        <div className="flex items-center justify-between gap-2 p-1.5">
          <fieldset
            className="flex gap-0.5 rounded-full bg-secondary p-0.5"
            disabled={isLoading}
          >
            <legend className="sr-only">Duration</legend>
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
                    "flex h-7 w-11 cursor-pointer items-center justify-center rounded-full text-xs font-medium tabular-nums transition-[background-color,color,scale] duration-150 select-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-40 active:scale-97",
                    duration === option
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {option}s
                </span>
              </label>
            ))}
          </fieldset>

          <button
            aria-pressed={promptsOnly}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium focus-ring transition-[background-color,color,scale] duration-150 select-none active:scale-97 disabled:pointer-events-none disabled:opacity-40",
              promptsOnly
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            )}
            disabled={isLoading}
            onClick={() => setPromptsOnly(!promptsOnly)}
            title="Save JSON + TXT prompts, skip video generation"
            type="button"
          >
            {promptsOnly && (
              <CheckIcon aria-hidden="true" className="size-3.5" />
            )}
            Prompts only
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {error && <InputNode.Error>{error}</InputNode.Error>}

        <InputNode.SubmitButton disabled={!canRun} isLoading={isLoading}>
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
