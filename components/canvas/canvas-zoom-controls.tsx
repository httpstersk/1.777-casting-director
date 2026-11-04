"use client"

import { useReactFlow, useStore } from "@xyflow/react"
import { memo } from "react"

import { Button } from "@/components/ui/button"
import { ZoomInIcon, ZoomOutIcon } from "@/lib/icons"

const selectZoomPercent = (state: { transform: [number, number, number] }) =>
  Math.round(state.transform[2] * 100)

/**
 * Floating bottom-right zoom & viewport control pill on the React Flow canvas.
 */
export const CanvasZoomControls = memo(function CanvasZoomControls() {
  const { fitView, zoomIn, zoomOut } = useReactFlow()
  const zoomPercent = useStore(selectZoomPercent)

  return (
    <div className="pointer-events-auto absolute right-4 bottom-4 z-20 flex items-center gap-1.5">
      <Button
        aria-label="Zoom out"
        onClick={() => void zoomOut({ duration: 200 })}
        size="icon-lg"
        title="Zoom out"
        variant="raised"
      >
        <ZoomOutIcon aria-hidden="true" />
      </Button>

      <Button
        aria-label="Fit entire pipeline in view"
        onClick={() => void fitView({ duration: 450, padding: 0.08 })}
        size="icon-lg"
        title="Fit entire pipeline (F)"
      >
        <span className="text-xs tabular-nums">{zoomPercent}%</span>
      </Button>

      <Button
        aria-label="Zoom in"
        onClick={() => void zoomIn({ duration: 200 })}
        size="icon-lg"
        title="Zoom in"
        variant="raised"
      >
        <ZoomInIcon aria-hidden="true" />
      </Button>
    </div>
  )
})
