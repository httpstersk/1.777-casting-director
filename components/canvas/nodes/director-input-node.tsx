"use client"

import { useAtom, useAtomValue } from "jotai"
import { type FormEvent, memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { Button } from "@/components/ui/button"
import { LiveDot } from "@/components/ui/live-dot"
import { Textarea } from "@/components/ui/textarea"
import {
  burstRunAtom,
  directorBriefAtom,
  directorDurationAtom,
  directorFramesAtom,
  directorRunAtom,
  isDirectorBriefDraftingAtom,
} from "@/lib/atoms"
import { CloseIcon, ProceedIcon } from "@/lib/icons"
import {
  DIRECTOR_BRIEF_MAX_LENGTH,
  DIRECTOR_DURATION_OPTIONS,
  MAX_DIRECTOR_FRAMES,
} from "@/lib/pipeline/constants"
import type { DirectorRun } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

/** Props for {@link DirectorSubmitContent}. */
interface DirectorSubmitContentProps {
  directorRun: DirectorRun | null
  isLoading: boolean
}

/** Resolves the submit button's label + icon for the loading/idle run states. */
function DirectorSubmitContent({
  directorRun,
  isLoading,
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
      <span>{directorRun ? "Re-direct drafts" : "Direct drafts"}</span>
      <InputNode.SubmitIconBubble>
        <ProceedIcon aria-hidden="true" />
      </InputNode.SubmitIconBubble>
    </>
  )
}

/**
 * Step 08 · Epic Director input node inside `group-director`.
 * Shows the stills picked in `07 · Selects`, the setpiece duration, the optional
 * brief, and the action that launches three Seedance 2.5 480p draft variations.
 */
export const DirectorInputNode = memo(function DirectorInputNode() {
  const { runDirector, toggleDirectorFrame } = useCanvasActions()

  const frames = useAtomValue(directorFramesAtom)
  const burstRun = useAtomValue(burstRunAtom)
  const directorRun = useAtomValue(directorRunAtom)
  const isDrafting = useAtomValue(isDirectorBriefDraftingAtom)
  const [brief, setBrief] = useAtom(directorBriefAtom)
  const [duration, setDuration] = useAtom(directorDurationAtom)

  const sheetCount = burstRun?.inputs?.characterSheets.length ?? 0
  const isLoading =
    directorRun?.status === "waiting" ||
    directorRun?.status === "directing" ||
    directorRun?.status === "generating"
  const error =
    directorRun?.status === "error" ? (directorRun.error ?? null) : null
  const canRun = !isLoading && frames.length > 0 && sheetCount > 0

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runDirector()
  }

  return (
    <InputNode.Root onSubmit={handleSubmit}>
      <section
        aria-labelledby="canvas-director-stills-label"
        className="space-y-2"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h3
            className="text-xs font-medium text-foreground"
            id="canvas-director-stills-label"
          >
            Selected stills
          </h3>
          <span className="text-xs text-muted-foreground tabular-nums">
            {frames.length}/{MAX_DIRECTOR_FRAMES}
          </span>
        </div>

        {frames.length === 0 ? (
          <p className="flex h-[110px] items-center justify-center rounded-field bg-secondary px-6 text-center text-xs leading-snug text-muted-foreground">
            Use the + on any still in 07 · Selects to add it here as a
            reference.
          </p>
        ) : (
          <ul className="grid h-[110px] grid-cols-4 content-start gap-2">
            {frames.map((frame, index) => (
              <li
                className="group/still relative aspect-video overflow-hidden rounded-field"
                key={frame.imageUrl}
              >
                <ProgressiveImage
                  alt={`Still ${index + 1}: ${frame.caption}`}
                  height={90}
                  sizes="96px"
                  src={frame.imageUrl}
                  width={160}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-1 left-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-primary-foreground"
                >
                  {index + 1}
                </span>
                <Button
                  aria-label={`Remove still ${index + 1} (Burst ${frame.burstId})`}
                  className="absolute top-1 right-1 opacity-0 transition-[opacity,background-color,color,scale] group-hover/still:opacity-100 focus-visible:opacity-100 disabled:hidden pointer-coarse:opacity-100"
                  disabled={isLoading}
                  onClick={() => toggleDirectorFrame(frame.imageUrl)}
                  size="icon-xs"
                >
                  <CloseIcon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <p className="text-xs text-muted-foreground tabular-nums">
          {sheetCount === 0
            ? "Run Step 06 to unlock character sheets."
            : `${sheetCount} character sheet${sheetCount === 1 ? "" : "s"} + ${frames.length} still${frames.length === 1 ? "" : "s"} → @Image 1–${sheetCount + frames.length}`}
        </p>
      </section>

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
                onChange={() => setDuration(option)}
                type="radio"
                value={option}
              />
              <span
                className={cn(
                  "flex h-8 cursor-pointer text-xs tabular-nums items-center justify-center rounded-full transition-[background-color,color] duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-40",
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

      <div className="flex flex-1 flex-col">
        <label className="sr-only" htmlFor="canvas-director-brief">
          Director brief (optional)
        </label>
        <Textarea
          className="nowheel flex-1"
          disabled={isLoading}
          id="canvas-director-brief"
          maxLength={DIRECTOR_BRIEF_MAX_LENGTH}
          onChange={(event) => setBrief(event.target.value)}
          placeholder={
            isDrafting
              ? "Epic Director is drafting a brief from your bursts…"
              : "Brief the director: the story, the escalation, the mood, the ending (optional)…"
          }
          value={brief}
        />
      </div>

      <div className="space-y-2">
        {error && <InputNode.Error>{error}</InputNode.Error>}

        <InputNode.SubmitButton disabled={!canRun}>
          <DirectorSubmitContent
            directorRun={directorRun}
            isLoading={isLoading}
          />
        </InputNode.SubmitButton>
      </div>
    </InputNode.Root>
  )
})
