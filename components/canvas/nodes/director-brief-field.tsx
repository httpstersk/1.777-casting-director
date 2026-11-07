"use client"

import { useAtom } from "jotai"
import { memo } from "react"

import { Textarea } from "@/components/ui/textarea"
import { directorBriefAtom } from "@/lib/atoms"
import { DIRECTOR_BRIEF_MAX_LENGTH } from "@/lib/pipeline/constants"

/** Props for {@link DirectorBriefField}. */
interface DirectorBriefFieldProps {
  /** Locks the textarea while an Epic Director run is in flight. */
  disabled: boolean
}

/** Step 09 brief: the optional concept the Epic Director reads when it runs. */
export const DirectorBriefField = memo(function DirectorBriefField({
  disabled,
}: DirectorBriefFieldProps) {
  const [brief, setBrief] = useAtom(directorBriefAtom)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <label
        className="text-xs font-medium text-foreground"
        htmlFor="canvas-director-brief"
      >
        Brief
      </label>
      <Textarea
        className="nowheel min-h-22 flex-1"
        disabled={disabled}
        id="canvas-director-brief"
        maxLength={DIRECTOR_BRIEF_MAX_LENGTH}
        onChange={(event) => setBrief(event.target.value)}
        placeholder="Brief the director: the story, the escalation, the mood, the ending (optional)…"
        value={brief}
      />
    </div>
  )
})
