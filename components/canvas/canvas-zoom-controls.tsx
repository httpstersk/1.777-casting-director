"use client"

import { useReactFlow, useStore } from "@xyflow/react"
import { memo } from "react"

import { STUDIO_CHROME_MOTION } from "@/components/casting/studio-shell"
import { Button } from "@/components/ui/button"
import { ZoomInIcon, ZoomOutIcon } from "@/lib/icons"
import { cn } from "@/lib/utils"

const selectZoomPercent = (state: { transform: [number, number, number] }) =>
  Math.round(state.transform[2] * 100)

/**
 * Floating bottom-right zoom control: one dark pill with minus, the live zoom
 * percentage (click to fit the whole pipeline), and plus.
 */
export const CanvasZoomControls = memo(function CanvasZoomControls() {
  const { fitView, zoomIn, zoomOut } = useReactFlow()
  const zoomPercent = useStore(selectZoomPercent)

  return (
    <div
      className={cn(
        "pointer-events-auto absolute right-[calc(var(--chrome-right,0px)+1rem)] bottom-16 z-20 flex items-center gap-0.5 rounded-full bg-hud p-1 md:bottom-4",
        STUDIO_CHROME_MOTION
      )}
    >
      <Button
        aria-label="Zoom out"
        onClick={() => void zoomOut({ duration: 200 })}
        size="icon-sm"
        title="Zoom out"
        variant="hud"
      >
        <ZoomOutIcon aria-hidden="true" />
      </Button>

      <Button
        aria-label="Fit entire pipeline in view"
        className="min-w-11 px-2"
        onClick={() => void fitView({ duration: 450, padding: 0.08 })}
        size="sm"
        title="Fit entire pipeline (F)"
        variant="hud"
      >
        <span className="text-xs tabular-nums">{zoomPercent}%</span>
      </Button>

      <Button
        aria-label="Zoom in"
        onClick={() => void zoomIn({ duration: 200 })}
        size="icon-sm"
        title="Zoom in"
        variant="hud"
      >
        <ZoomInIcon aria-hidden="true" />
      </Button>
    </div>
  )
})
