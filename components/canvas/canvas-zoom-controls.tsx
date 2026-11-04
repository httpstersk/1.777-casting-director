"use client"

import { Minus, Plus } from "@phosphor-icons/react"
import { useReactFlow, useStore } from "@xyflow/react"
import { memo } from "react"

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
      <button
        aria-label="Zoom out"
        className="studio-flat-bar inline-flex size-10 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.95]"
        onClick={() => void zoomOut({ duration: 200 })}
        title="Zoom out"
        type="button"
      >
        <Minus aria-hidden="true" className="size-4" />
      </button>

      <button
        aria-label="Fit entire pipeline in view"
        className="inline-flex size-10 items-center justify-center rounded-full bg-foreground font-dot text-[11px] tracking-wider text-background tabular-nums transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.96]"
        onClick={() => void fitView({ duration: 450, padding: 0.08 })}
        title="Fit entire pipeline (F)"
        type="button"
      >
        {zoomPercent}%
      </button>

      <button
        aria-label="Zoom in"
        className="studio-flat-bar inline-flex size-10 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.95]"
        onClick={() => void zoomIn({ duration: 200 })}
        title="Zoom in"
        type="button"
      >
        <Plus aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
})
