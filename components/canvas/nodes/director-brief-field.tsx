"use client"

import { useAtom, useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { type CSSProperties, memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { Button } from "@/components/ui/button"
import { LiveDot } from "@/components/ui/live-dot"
import { Textarea } from "@/components/ui/textarea"
import {
  burstRunAtom,
  directorBriefAtom,
  directorStoryIdeasAtom,
  directorStoryIdeasStatusAtom,
} from "@/lib/atoms"
import {
  DIRECTOR_BRIEF_MAX_LENGTH,
  DIRECTOR_STORY_IDEA_COUNT,
} from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

/** True once the burst run has finished with a clip the Epic Director can read ideas from. */
const canSuggestIdeasAtom = selectAtom(
  burstRunAtom,
  (run) =>
    run?.status === "done" &&
    run.inputs !== undefined &&
    run.bursts.some((burst) => burst.status === "ready")
)

const STORY_LABEL_ID = "canvas-director-story-label"

/** Props for {@link DirectorBriefField}. */
interface DirectorBriefFieldProps {
  /** Locks the cards and the textarea while an Epic Director run is in flight. */
  disabled: boolean
}

/**
 * Step 08 brief: the Epic Director's story ideas as pickable cards, above the
 * brief textarea. Picking a card copies it into the textarea, which stays the
 * single editable source of truth the run reads. Nothing is ever written into
 * the brief without the user choosing it.
 */
export const DirectorBriefField = memo(function DirectorBriefField({
  disabled,
}: DirectorBriefFieldProps) {
  const { refreshStoryIdeas } = useCanvasActions()
  const ideas = useAtomValue(directorStoryIdeasAtom)
  const status = useAtomValue(directorStoryIdeasStatusAtom)
  const canSuggest = useAtomValue(canSuggestIdeasAtom)
  const [brief, setBrief] = useAtom(directorBriefAtom)

  const isDrafting = status === "drafting"
  const hasIdeas = ideas.length > 0
  const selectedBrief = brief.trim()

  function requestIdeas() {
    void refreshStoryIdeas()
  }

  return (
    <section
      aria-labelledby={STORY_LABEL_ID}
      className="flex min-h-0 flex-1 flex-col gap-2"
    >
      <div className="flex h-6 items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-foreground" id={STORY_LABEL_ID}>
          Story
        </h3>
        {isDrafting && (
          <span
            className="flex items-center gap-1.5 text-xs text-muted-foreground"
            role="status"
          >
            <LiveDot size="sm" />
            Writing story ideas…
          </span>
        )}
        {!isDrafting && hasIdeas && (
          <Button
            disabled={disabled}
            onClick={requestIdeas}
            size="xs"
            type="button"
            variant="ghost"
          >
            New ideas
          </Button>
        )}
      </div>

      {status === "error" && hasIdeas && (
        <p className="text-xs text-destructive" role="alert">
          New ideas failed to load. These are your earlier ones.
        </p>
      )}

      {isDrafting ? (
        <div
          aria-hidden="true"
          className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden"
        >
          {Array.from({ length: DIRECTOR_STORY_IDEA_COUNT }, (_, index) => (
            <div
              className="h-14 shrink-0 rounded-field bg-secondary motion-safe:animate-pulse"
              key={index}
              style={{ animationDelay: `${index * 120}ms` }}
            />
          ))}
        </div>
      ) : hasIdeas ? (
        <div
          aria-labelledby={STORY_LABEL_ID}
          className="nowheel flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto"
          role="radiogroup"
        >
          {ideas.map((idea, index) => {
            const isSelected = selectedBrief === idea
            return (
              <label
                className="frame-tile-enter relative block shrink-0"
                key={idea}
                style={{ "--enter-delay": `${index * 40}ms` } as CSSProperties}
              >
                <input
                  checked={isSelected}
                  className="peer sr-only"
                  disabled={disabled}
                  name="canvas-director-story-idea"
                  onChange={() => setBrief(idea)}
                  type="radio"
                  value={idea}
                />
                <span
                  className={cn(
                    "block cursor-pointer rounded-field px-3 py-2 text-xs leading-snug transition-[background-color,color] duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-40",
                    isSelected
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-foreground hover:bg-accent"
                  )}
                >
                  {idea}
                </span>
              </label>
            )
          })}
        </div>
      ) : status === "error" ? (
        <div className="flex min-h-0 flex-1 flex-col items-start justify-center gap-2 rounded-field bg-destructive/10 px-3 py-3">
          <p className="text-xs font-medium text-destructive" role="alert">
            Story ideas failed to load. You can still write your own brief.
          </p>
          <Button
            disabled={disabled}
            onClick={requestIdeas}
            size="xs"
            type="button"
            variant="secondary"
          >
            Try again
          </Button>
        </div>
      ) : canSuggest ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-field bg-secondary px-6 text-center">
          <p className="text-xs leading-snug text-muted-foreground">
            Get {DIRECTOR_STORY_IDEA_COUNT} story ideas from your bursts.
          </p>
          <Button
            disabled={disabled}
            onClick={requestIdeas}
            size="sm"
            type="button"
            variant="raised"
          >
            Suggest story ideas
          </Button>
        </div>
      ) : (
        <p className="flex min-h-0 flex-1 items-center justify-center rounded-field bg-secondary px-6 text-center text-xs leading-snug text-muted-foreground">
          Story ideas appear here once 06 · Bursts finish.
        </p>
      )}

      <label className="sr-only" htmlFor="canvas-director-brief">
        Director brief (optional)
      </label>
      <Textarea
        className="nowheel h-22 shrink-0"
        disabled={disabled}
        id="canvas-director-brief"
        maxLength={DIRECTOR_BRIEF_MAX_LENGTH}
        onChange={(event) => setBrief(event.target.value)}
        placeholder={
          hasIdeas
            ? "Pick an idea above or write your own…"
            : "Brief the director: the story, the escalation, the mood, the ending (optional)…"
        }
        value={brief}
      />
    </section>
  )
})
