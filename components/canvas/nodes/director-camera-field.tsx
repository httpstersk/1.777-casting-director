"use client"

import { useAtom, useAtomValue } from "jotai"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { Button } from "@/components/ui/button"
import { LiveDot } from "@/components/ui/live-dot"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  cameraLookLineAtom,
  cameraZoomLensAtom,
  sceneCameraReportStatusAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import { CAMERA_LOOK_LINE_MAX_LENGTH } from "@/lib/pipeline/constants"

const CAMERA_LABEL_ID = "canvas-director-camera-label"
const ZOOM_LABEL_ID = "canvas-director-camera-zoom-label"

/** Props for {@link DirectorCameraField}. */
interface DirectorCameraFieldProps {
  /** Locks the field while an Epic Director run is in flight. */
  disabled: boolean
}

/**
 * Step 09 camera report: the "Shot on ..." look line the Scene Camera Analyst
 * read from the Step 04 scene still, plus whether it was a zoom lens. Both stay
 * editable and are what the Epic Director reads. Fixed rows (24 + 72 + 24px)
 * so the node height matches `DIRECTOR_INPUT_HEIGHT` in the canvas layout.
 */
export const DirectorCameraField = memo(function DirectorCameraField({
  disabled,
}: DirectorCameraFieldProps) {
  const { reanalyzeSceneStill } = useCanvasActions()
  const [lookLine, setLookLine] = useAtom(cameraLookLineAtom)
  const [zoomLens, setZoomLens] = useAtom(cameraZoomLensAtom)
  const status = useAtomValue(sceneCameraReportStatusAtom)
  const sceneStill = useAtomValue(sceneStillImageAtom)

  const isAnalyzing = status === "analyzing"
  const hasError = status === "error"
  const hasSceneStill = Boolean(sceneStill)
  const isLocked = disabled || isAnalyzing

  function requestAnalysis() {
    void reanalyzeSceneStill()
  }

  return (
    <section
      aria-labelledby={CAMERA_LABEL_ID}
      className="flex shrink-0 flex-col gap-2"
    >
      <div className="flex h-6 items-center justify-between gap-2">
        <h3
          className="text-xs font-medium text-foreground"
          id={CAMERA_LABEL_ID}
        >
          Camera
        </h3>
        {isAnalyzing && (
          <span
            className="flex items-center gap-1.5 text-xs text-muted-foreground"
            role="status"
          >
            <LiveDot size="sm" />
            Reading the camera…
          </span>
        )}
        {hasError && (
          <span className="flex items-center gap-1.5">
            <span className="text-xs text-destructive" role="alert">
              Camera read failed
            </span>
            <Button
              disabled={disabled || !hasSceneStill}
              onClick={requestAnalysis}
              size="xs"
              type="button"
              variant="secondary"
            >
              Try again
            </Button>
          </span>
        )}
      </div>

      <label className="sr-only" htmlFor="canvas-director-camera">
        Camera look line (optional)
      </label>
      <Textarea
        className="nowheel h-18 shrink-0"
        disabled={isLocked}
        id="canvas-director-camera"
        maxLength={CAMERA_LOOK_LINE_MAX_LENGTH}
        onChange={(event) => setLookLine(event.target.value)}
        placeholder={
          hasSceneStill
            ? "Shot on… camera, lens, stock, light (optional)"
            : "Upload a scene still in 04 · Scene and its camera is read here (optional)"
        }
        value={lookLine}
      />

      <div className="flex h-6 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Switch
            aria-labelledby={ZOOM_LABEL_ID}
            checked={zoomLens}
            disabled={isLocked}
            onCheckedChange={setZoomLens}
          />
          <span
            className="text-xs text-muted-foreground"
            id={ZOOM_LABEL_ID}
            title="Lets the Epic Director use zoom moves"
          >
            Zoom lens
          </span>
        </div>
        {hasSceneStill && !hasError && (
          <Button
            disabled={isLocked}
            onClick={requestAnalysis}
            size="xs"
            type="button"
            variant="ghost"
          >
            Re-analyse
          </Button>
        )}
      </div>
    </section>
  )
})
