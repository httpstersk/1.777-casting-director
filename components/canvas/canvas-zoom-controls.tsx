"use client"

import { CornersOut, Minus, Plus } from "@phosphor-icons/react"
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
    <div className="pointer-events-auto absolute right-3 bottom-3 z-20 flex h-9 items-center gap-0.5 rounded-lg border border-border bg-card/90 p-1 shadow-xs backdrop-blur-md">
      <button
        aria-label="Zoom out"
        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        onClick={() => void zoomOut({ duration: 200 })}
        title="Zoom out"
        type="button"
      >
        <Minus aria-hidden="true" className="size-3.5" />
      </button>

      <button
        aria-label="Fit entire pipeline in view"
        className="inline-flex h-7 min-w-[52px] items-center justify-center rounded-md px-1.5 font-mono text-[11px] text-foreground tabular-nums transition-colors hover:bg-secondary"
        onClick={() => void fitView({ duration: 450, padding: 0.08 })}
        title="Fit entire pipeline (F)"
        type="button"
      >
        {zoomPercent}%
      </button>

      <button
        aria-label="Zoom in"
        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        onClick={() => void zoomIn({ duration: 200 })}
        title="Zoom in"
        type="button"
      >
        <Plus aria-hidden="true" className="size-3.5" />
      </button>

      <button
        aria-label="Fit pipeline bounds"
        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        onClick={() => void fitView({ duration: 450, padding: 0.08 })}
        title="Fit all groups (F)"
        type="button"
      >
        <CornersOut aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  )
})
