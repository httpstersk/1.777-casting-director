"use client"

import { ArrowUpRight, X } from "@phosphor-icons/react"
import { useAtom, useAtomValue } from "jotai"
import { type FormEvent, memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import {
  burstRunAtom,
  directorBriefAtom,
  directorDurationAtom,
  directorFramesAtom,
  directorRunAtom,
} from "@/lib/atoms"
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
        <span className="font-dot tracking-wider uppercase">
          {directorRun?.status === "generating" ? "Rendering…" : "Directing…"}
        </span>
        <InputNode.SubmitIconBubble tone="pulse">
          <span
            aria-label="Epic Director in progress"
            className="size-2 animate-pulse rounded-full bg-signal"
          />
        </InputNode.SubmitIconBubble>
      </>
    )
  }

  return (
    <>
      <span>{directorRun ? "Re-direct drafts" : "Direct drafts"}</span>
      <InputNode.SubmitIconBubble>
        <ArrowUpRight aria-hidden="true" className="size-3.5" weight="bold" />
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
            className="text-xs font-bold tracking-[-0.02em] text-foreground"
            id="canvas-director-stills-label"
          >
            Selected stills
          </h3>
          <span className="font-dot text-[11px] tracking-wider text-muted-foreground tabular-nums">
            {frames.length}/{MAX_DIRECTOR_FRAMES}
          </span>
        </div>

        {frames.length === 0 ? (
          <p className="flex h-[110px] items-center justify-center rounded-2xl border border-dashed border-border px-6 text-center text-[11px] leading-snug text-muted-foreground">
            Use the + on any still in 07 · Selects to add it here as a
            reference.
          </p>
        ) : (
          <ul className="grid h-[110px] grid-cols-4 content-start gap-2">
            {frames.map((frame, index) => (
              <li
                className="group/still relative aspect-video overflow-hidden rounded-lg"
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
                  className="pointer-events-none absolute bottom-0.5 left-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground/85 px-1 font-dot text-[9px] text-background tabular-nums"
                >
                  {index + 1}
                </span>
                <button
                  aria-label={`Remove still ${index + 1} (Burst ${frame.burstId})`}
                  className="absolute top-0.5 right-0.5 inline-flex size-4 items-center justify-center rounded-full bg-foreground/85 text-background opacity-0 transition-[opacity,transform] duration-150 group-hover/still:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.92] disabled:hidden pointer-coarse:opacity-100"
                  disabled={isLoading}
                  onClick={() => toggleDirectorFrame(frame.imageUrl)}
                  type="button"
                >
                  <X aria-hidden="true" className="size-2.5" weight="bold" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="text-[11px] text-muted-foreground tabular-nums">
          {sheetCount === 0
            ? "Run Step 06 to unlock character sheets."
            : `${sheetCount} character sheet${sheetCount === 1 ? "" : "s"} + ${frames.length} still${frames.length === 1 ? "" : "s"} → @Image 1–${sheetCount + frames.length}`}
        </p>
      </section>

      <fieldset className="space-y-2" disabled={isLoading}>
        <legend className="text-xs font-bold tracking-[-0.02em] text-foreground">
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
                  "flex h-8 cursor-pointer items-center justify-center rounded-full font-dot text-xs tracking-wider tabular-nums transition-[background-color,color] duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
                  duration === option
                    ? "bg-foreground text-background"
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
        <textarea
          className="nowheel flex-1 resize-none rounded-2xl bg-secondary px-3.5 py-3 text-xs leading-relaxed font-medium text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
          disabled={isLoading}
          id="canvas-director-brief"
          maxLength={DIRECTOR_BRIEF_MAX_LENGTH}
          onChange={(event) => setBrief(event.target.value)}
          placeholder="Brief the director: the story, the escalation, the mood, the ending (optional)…"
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
