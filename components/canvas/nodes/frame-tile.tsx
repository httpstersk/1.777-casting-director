"use client"

import { useAtomValue } from "jotai"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  directorIsAtCapAtom,
  getDirectorFrameOrderAtom,
  isStoryboardDisabledAtom,
} from "@/lib/atoms"
import { formatStepLabel } from "@/lib/canvas/layout"
import { AddIcon } from "@/lib/icons"
import { MAX_DIRECTOR_FRAMES } from "@/lib/pipeline/constants"
import type { BurstFrameSelect, BurstId } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

const FRAME_ENTER_STAGGER_MS = 60
const FRAME_ENTER_STAGGER_MAX_INDEX = 12

/** Props for {@link FrameTile}. */
interface FrameTileProps {
  /** Burst the still was cut from. */
  burstId: BurstId
  /** The still picked by the Frame Selects Editor. */
  frame: BurstFrameSelect
  /** 0-based position of the still in its row, used for the title and entry stagger. */
  frameIndex: number
}

/**
 * Step 09 · A single still picked by the Frame Selects Editor, shown with the
 * editor's slate caption; the corner toggle adds the still to the Step 10 Epic
 * Director's references. Sits inside the row's horizontal slider.
 */
export const FrameTile = memo(function FrameTile({
  burstId,
  frame,
  frameIndex,
}: FrameTileProps) {
  const { toggleDirectorFrame } = useCanvasActions()

  const directorOrder = useAtomValue(getDirectorFrameOrderAtom(frame.imageUrl))
  const isDirectorAtCap = useAtomValue(directorIsAtCapAtom)
  const target = useAtomValue(isStoryboardDisabledAtom)
    ? formatStepLabel("director")
    : formatStepLabel("shotList")

  const timestampLabel = `${frame.timestampSeconds.toFixed(2)}s`
  const title = `Burst ${burstId} · Select ${frameIndex + 1}`
  const isDirectorSelected = directorOrder >= 0
  const isToggleDisabled = !isDirectorSelected && isDirectorAtCap

  return (
    <div
      className={cn(
        "frame-tile-enter nodrag nopan studio-tile group relative h-full w-full overflow-hidden",
        isDirectorSelected && "halo-selected"
      )}
      style={{
        "--enter-delay": `${Math.min(frameIndex, FRAME_ENTER_STAGGER_MAX_INDEX) * FRAME_ENTER_STAGGER_MS}ms`,
      }}
    >
      <div className="flex h-full w-full flex-col overflow-hidden text-left">
        <TileNode.Media>
          <ProgressiveImage
            alt={frame.caption}
            height={480}
            sizes="195px"
            src={frame.imageUrl}
            width={854}
          />
          <Badge
            className="pointer-events-none absolute top-2.5 left-2.5"
            variant="solid"
          >
            {timestampLabel}
          </Badge>
        </TileNode.Media>
        {/* Fixed 56px caption bar, reserved even when zoomed out so the media keeps its 16:9 frame. */}
        <div className="h-14 shrink-0 overflow-hidden px-2.5 py-1.5">
          <p className="canvas-detail line-clamp-2 text-xs text-muted-foreground">
            {frame.caption}
          </p>
        </div>
      </div>

      <Button
        aria-label={
          isDirectorSelected
            ? `Remove ${title} from the ${target}`
            : `Add ${title} to the ${target}`
        }
        aria-pressed={isDirectorSelected}
        className={cn(
          "canvas-detail absolute top-2.5 right-2.5 transition-[opacity,background-color,color,scale]",
          !isDirectorSelected &&
            "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 pointer-coarse:disabled:opacity-40"
        )}
        disabled={isToggleDisabled}
        onClick={() => toggleDirectorFrame(frame.imageUrl)}
        size="icon-xs"
        variant={isDirectorSelected ? "default" : "raised"}
        title={
          isToggleDisabled
            ? `Stills are full (${MAX_DIRECTOR_FRAMES} max)`
            : isDirectorSelected
              ? `Remove from ${target}`
              : `Add to ${target}`
        }
      >
        {isDirectorSelected ? (
          <span aria-hidden="true" className="text-xs tabular-nums">
            {directorOrder + 1}
          </span>
        ) : (
          <AddIcon aria-hidden="true" />
        )}
      </Button>
    </div>
  )
})
