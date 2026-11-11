"use client"

import { useAtomValue } from "jotai"
import { memo, useId } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { directorBriefAtom } from "@/lib/atoms"
import { DIRECTOR_BRIEF_MAX_LENGTH } from "@/lib/pipeline/constants"

/** Props for {@link DirectorBriefField}. */
interface DirectorBriefFieldProps {
  /** Locks the textarea while an Epic Director run is in flight. */
  disabled: boolean
}

/** Step 10 brief: the hero textarea inside the Director composer. */
export const DirectorBriefField = memo(function DirectorBriefField({
  disabled,
}: DirectorBriefFieldProps) {
  const { setDirectorBrief } = useCanvasActions()
  const brief = useAtomValue(directorBriefAtom)
  const briefId = useId()

  return (
    <>
      <label className="sr-only" htmlFor={briefId}>
        Brief (optional)
      </label>
      <textarea
        className="nowheel min-h-0 w-full flex-1 resize-none bg-transparent px-4 pt-3.5 text-xs leading-relaxed text-foreground outline-none placeholder:text-muted-foreground disabled:pointer-events-none disabled:opacity-40"
        disabled={disabled}
        id={briefId}
        maxLength={DIRECTOR_BRIEF_MAX_LENGTH}
        onChange={(event) => setDirectorBrief(event.target.value)}
        placeholder="Brief the director: the story, the escalation, the mood, the ending (optional). A brief skips Shot List…"
        value={brief}
      />
    </>
  )
})
