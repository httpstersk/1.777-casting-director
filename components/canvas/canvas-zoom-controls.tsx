"use client"

import {
  type ReactFlowState,
  useOptionsStore,
  useReactFlow,
  useShallow,
  useViewportStore,
  type ViewportStore,
} from "@xyflow/react"
import { memo } from "react"

import { STUDIO_CHROME_MOTION } from "@/components/casting/studio-shell"
import { Button } from "@/components/ui/button"
import { ZoomInIcon, ZoomOutIcon } from "@/lib/icons"
import { cn } from "@/lib/utils"

import {
  getCanvasMotionDuration,
  useCanvasFitPadding,
} from "./use-canvas-viewport"

const selectZoomPercent = (state: ViewportStore) =>
  Math.round(state.transform[2] * 100)

const selectZoomLimits = (state: ReactFlowState) => ({
  maxZoom: state.maxZoom,
  minZoom: state.minZoom,
})

/**
 * Floating bottom-right zoom control: one dark pill with minus, the live zoom
 * percentage (click to fit the whole pipeline), and plus.
 */
export const CanvasZoomControls = memo(function CanvasZoomControls() {
  const { fitView, zoomIn, zoomOut } = useReactFlow()
  const zoomPercent = useViewportStore(selectZoomPercent)
  const { maxZoom, minZoom } = useOptionsStore(useShallow(selectZoomLimits))
  const getFitPadding = useCanvasFitPadding()

  const isAtMinZoom = zoomPercent <= Math.round(minZoom * 100)
  const isAtMaxZoom = zoomPercent >= Math.round(maxZoom * 100)

  return (
    <div
      className={cn(
        "@container pointer-events-none absolute right-(--chrome-right) bottom-0 left-(--chrome-left) z-20",
        STUDIO_CHROME_MOTION
      )}
    >
      <div className="pointer-events-auto absolute right-4 bottom-16 flex items-center gap-0.5 rounded-full bg-hud p-1 @min-[840px]:bottom-4">
        <Button
          aria-label="Zoom out"
          disabled={isAtMinZoom}
          onClick={() =>
            void zoomOut({ duration: getCanvasMotionDuration(200) })
          }
          size="icon-sm"
          title="Zoom out (-)"
          variant="hud"
        >
          <ZoomOutIcon aria-hidden="true" />
        </Button>

        <Button
          aria-label="Fit entire pipeline in view"
          className="min-w-11 px-2"
          onClick={() =>
            void fitView({
              duration: getCanvasMotionDuration(450),
              padding: getFitPadding("overview"),
            })
          }
          size="sm"
          title="Fit entire pipeline (F)"
          variant="hud"
        >
          <span className="text-xs tabular-nums">{zoomPercent}%</span>
        </Button>

        <Button
          aria-label="Zoom in"
          disabled={isAtMaxZoom}
          onClick={() =>
            void zoomIn({ duration: getCanvasMotionDuration(200) })
          }
          size="icon-sm"
          title="Zoom in (+)"
          variant="hud"
        >
          <ZoomInIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
})
