"use client"

import { useAtom, useAtomValue } from "jotai"
import { memo, useId, useState } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { StepAction } from "@/components/canvas/step-action/step-action"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import {
  cameraLookLineAtom,
  isSceneMoodBoardAtom,
  sceneCameraReportStatusAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import { ExpandIcon, RegenerateIcon } from "@/lib/icons"
import { CAMERA_LOOK_LINE_MAX_LENGTH } from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

/** Props for {@link DirectorCameraField}. */
interface DirectorCameraFieldProps {
  /** Locks the field while an Epic Director run is in flight. */
  disabled: boolean
}

/**
 * Step 10 camera report: the "Shot on ..." look line the Scene Camera Analyst
 * read from the Step 04 scene still. Collapses to a single-line summary bar
 * until expanded, while keeping the status/re-analyse control accessible on the right.
 */
export const DirectorCameraField = memo(function DirectorCameraField({
  disabled,
}: DirectorCameraFieldProps) {
  const { reanalyzeSceneStill } = useCanvasActions()
  const [lookLine, setLookLine] = useAtom(cameraLookLineAtom)
  const status = useAtomValue(sceneCameraReportStatusAtom)
  const sceneStill = useAtomValue(sceneStillImageAtom)
  const isMoodBoard = useAtomValue(isSceneMoodBoardAtom)
  const [cameraOpen, setCameraOpen] = useState(false)
  const cameraFieldId = useId()

  const isAnalyzing = status === "analyzing"
  const hasError = status === "error"
  const hasSceneStill = Boolean(sceneStill)
  const isLocked = disabled || isAnalyzing

  function requestAnalysis() {
    void reanalyzeSceneStill()
  }

  return (
    <section
      className={cn("studio-tile shrink-0", isAnalyzing && "generating-border")}
    >
      <div className="flex h-10 items-center gap-2 pr-1.5 pl-3.5">
        <button
          aria-controls={cameraOpen ? cameraFieldId : undefined}
          aria-expanded={cameraOpen}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-full text-left focus-ring"
          onClick={() => setCameraOpen((open) => !open)}
          type="button"
        >
          <span className="text-xs font-medium text-foreground">Camera</span>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
            {lookLine ||
              (hasSceneStill
                ? "Not set"
                : isMoodBoard
                  ? "Blended from 06 · Scene"
                  : "From 06 · Scene")}
          </span>
          <ExpandIcon
            aria-hidden="true"
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
              cameraOpen && "rotate-180"
            )}
          />
        </button>

        {isAnalyzing && (
          <span
            className="flex items-center gap-1.5 pr-2 text-xs text-foreground"
            role="status"
          >
            <Spinner size="xs" />
            <span className="text-shimmer">
              {isMoodBoard ? "Reading mood board…" : "Reading the camera…"}
            </span>
          </span>
        )}
        {hasError && (
          <span className="flex items-center gap-1.5">
            <span className="text-xs text-destructive" role="alert">
              Read failed
            </span>
            <StepAction
              disabled={disabled || !hasSceneStill}
              icon={<RegenerateIcon aria-hidden="true" />}
              onClick={requestAnalysis}
              size="compact"
              variant="raised"
            >
              Try again
            </StepAction>
          </span>
        )}
        {hasSceneStill && !isAnalyzing && !hasError && (
          <StepAction
            disabled={disabled}
            icon={<RegenerateIcon aria-hidden="true" />}
            onClick={requestAnalysis}
            size="compact"
            variant="raised"
          >
            Re-analyse
          </StepAction>
        )}
      </div>

      {cameraOpen && (
        <div className="px-1.5 pb-1.5">
          <label className="sr-only" htmlFor={cameraFieldId}>
            Camera look line (optional)
          </label>
          <Textarea
            className="nowheel field-sizing-content max-h-36 min-h-14"
            disabled={isLocked}
            id={cameraFieldId}
            maxLength={CAMERA_LOOK_LINE_MAX_LENGTH}
            onChange={(event) => setLookLine(event.target.value)}
            placeholder={
              hasSceneStill
                ? "Shot on… camera, lens, stock, light (optional)"
                : "Upload a scene still or mood board in 06 · Scene to read its camera (optional)"
            }
            rows={3}
            value={lookLine}
          />
        </div>
      )}
    </section>
  )
})
