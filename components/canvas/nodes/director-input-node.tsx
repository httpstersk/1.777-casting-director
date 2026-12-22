"use client"

import { useAtom, useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { type FormEvent, memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { StepAction } from "@/components/canvas/step-action/step-action"
import { InputNode } from "@/components/canvas/input-node/input-node"
import { DirectorBriefField } from "@/components/canvas/nodes/director-brief-field"
import { DirectorCameraField } from "@/components/canvas/nodes/director-camera-field"
import {
  burstSheetCountAtom,
  directorDurationAtom,
  directorFramesAtom,
  directorPromptsOnlyAtom,
  directorRunAtom,
  directorTechniqueAtom,
  effectiveVideoModelAtom,
  isStoryboardDisabledAtom,
  shotListLengthAtom,
} from "@/lib/atoms"
import { Button } from "@/components/ui/button"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { CheckIcon, ProceedIcon } from "@/lib/icons"
import {
  DEFAULT_DIRECTOR_TECHNIQUE,
  DIRECTOR_DURATION_OPTIONS,
  DIRECTOR_TECHNIQUE_OPTIONS,
  type DirectorTechniqueSelection,
  resolveDirectorTechnique,
  resolveVideoModelOption,
} from "@/lib/pipeline/constants"
import { isRunInFlight } from "@/lib/runs"
import { formatStepLabel } from "@/lib/canvas/layout"
import { cn } from "@/lib/utils"

const selectDirectorInputState = selectAtom(
  directorRunAtom,
  (run) => ({
    error: run?.status === "error" ? (run.error ?? null) : null,
    hasRun: Boolean(run),
    isLoading: isRunInFlight(run),
    isRendering: run?.status === "generating",
  }),
  (a, b) =>
    a.error === b.error &&
    a.hasRun === b.hasRun &&
    a.isLoading === b.isLoading &&
    a.isRendering === b.isRendering
)

const DURATION_SEGMENT_OPTIONS = DIRECTOR_DURATION_OPTIONS.map((seconds) => ({
  label: `${seconds}s`,
  value: String(seconds),
}))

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

/**
 * Step 10 · Epic Director input node inside `group-director`.
 * Built as a composer: readiness chips at the top, a collapsible single-line
 * camera summary, and a tall hero brief editor with the clip duration and
 * prompts-only toggle docked inside its bottom toolbar.
 */
export const DirectorInputNode = memo(function DirectorInputNode() {
  const { runDirector, syncShotList } = useCanvasActions()

  const frames = useAtomValue(directorFramesAtom)
  const shotCount = useAtomValue(shotListLengthAtom)
  const isStoryboardDisabled = useAtomValue(isStoryboardDisabledAtom)
  const sheetCount = useAtomValue(burstSheetCountAtom)
  const { error, hasRun, isLoading, isRendering } = useAtomValue(
    selectDirectorInputState
  )
  const [duration, setDuration] = useAtom(directorDurationAtom)
  const [technique, setTechnique] = useAtom(directorTechniqueAtom)
  const [promptsOnly, setPromptsOnly] = useAtom(directorPromptsOnlyAtom)
  const videoModel = useAtomValue(effectiveVideoModelAtom)
  const videoModelOption = resolveVideoModelOption(videoModel)
  const autoTechniqueId = resolveDirectorTechnique(
    videoModel,
    DEFAULT_DIRECTOR_TECHNIQUE
  )
  const autoTechniqueOption =
    DIRECTOR_TECHNIQUE_OPTIONS.find((opt) => opt.id === autoTechniqueId) ??
    DIRECTOR_TECHNIQUE_OPTIONS[0]
  const techniqueOptions: readonly {
    label: string
    title: string
    value: DirectorTechniqueSelection
  }[] = [
    {
      label: "Auto",
      title: `Match active video model (currently ${autoTechniqueOption.label} · ${autoTechniqueOption.shortDescription})`,
      value: DEFAULT_DIRECTOR_TECHNIQUE,
    },
    ...DIRECTOR_TECHNIQUE_OPTIONS.map((option) => ({
      label: option.label,
      title: `${option.id} · ${option.shortDescription}`,
      value: option.id,
    })),
  ]

  const canRun = !isLoading && frames.length > 0 && sheetCount > 0

  const chips = [
    { label: plural(sheetCount, "sheet"), ready: sheetCount > 0 },
    { label: plural(frames.length, "still"), ready: frames.length > 0 },
    ...(isStoryboardDisabled
      ? []
      : [{ label: plural(shotCount, "shot"), ready: shotCount > 0 }]),
  ]

  const hint = isStoryboardDisabled
    ? `A brief is written, so ${formatStepLabel("shotList")} is skipped.`
    : sheetCount === 0
      ? `Run ${formatStepLabel("bursts")} to unlock character sheets.`
      : frames.length === 0
        ? `Pick stills in ${formatStepLabel("selects")}. They show in ${formatStepLabel("shotList")}.`
        : videoModelOption.inputMode === "image-to-video"
          ? `${videoModelOption.longLabel} animates from the first selected still (@image_1); voices are omitted.`
          : `References map to @Image 1–${sheetCount + frames.length}.`

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runDirector()
  }

  return (
    <InputNode.Root onSubmit={handleSubmit}>
      <div className="shrink-0 space-y-2" role="status">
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
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>

      <DirectorCameraField disabled={isLoading} />

      <section className="studio-tile shrink-0">
        <div className="flex h-10 items-center justify-between gap-2 pr-1.5 pl-3.5">
          <span className="text-xs font-medium text-foreground">Technique</span>
          <SegmentedControl
            aria-label="Prompting technique"
            disabled={isLoading}
            onValueChange={setTechnique}
            options={techniqueOptions}
            size="sm"
            value={technique}
            variant="raised"
          />
        </div>
      </section>

      <div className="flex min-h-0 flex-1 flex-col rounded-tile bg-raised has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
        <DirectorBriefField disabled={isLoading} />

        <div className="flex items-center justify-between gap-2 p-1.5">
          <SegmentedControl
            aria-label="Duration"
            disabled={isLoading}
            itemClassName="min-w-11 tabular-nums"
            onValueChange={(next) => {
              setDuration(Number(next))
              syncShotList()
            }}
            options={DURATION_SEGMENT_OPTIONS}
            size="sm"
            value={String(duration)}
            variant="surface"
          />

          <Button
            aria-pressed={promptsOnly}
            className={cn(!promptsOnly && "text-muted-foreground hover:text-foreground")}
            disabled={isLoading}
            onClick={() => setPromptsOnly(!promptsOnly)}
            size="sm"
            title="Save JSON + TXT prompts, skip video generation"
            type="button"
            variant={promptsOnly ? "default" : "secondary"}
          >
            {promptsOnly && <CheckIcon aria-hidden="true" />}
            Prompts only
          </Button>
        </div>
      </div>

      <div className="shrink-0 space-y-2.5">
        {error && <InputNode.Error>{error}</InputNode.Error>}

        <StepAction
          disabled={!canRun}
          icon={<ProceedIcon aria-hidden="true" />}
          isLoading={isLoading}
          loadingLabel={isRendering ? "Rendering…" : "Directing…"}
          type="submit"
        >
          {promptsOnly
            ? hasRun
              ? "Re-write prompts"
              : "Write prompts"
            : hasRun
              ? "Re-direct drafts"
              : "Direct drafts"}
        </StepAction>
      </div>
    </InputNode.Root>
  )
})
