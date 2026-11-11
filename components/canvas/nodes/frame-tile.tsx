"use client"

import { useAtomValue } from "jotai"
import { memo } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  directorIsAtCapAtom,
  getDirectorFrameOrderAtom,
  isStoryboardDisabledAtom,
} from "@/lib/atoms"
import { AddIcon } from "@/lib/icons"
import { MAX_DIRECTOR_FRAMES } from "@/lib/pipeline/constants"
import type { BurstFrameSelect, BurstId } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"

const FRAME_ENTER_STAGGER_MS = 60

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
  const isDetailVisible = useCanvasDetailVisible()

  const directorOrder = useAtomValue(getDirectorFrameOrderAtom(frame.imageUrl))
  const isDirectorAtCap = useAtomValue(directorIsAtCapAtom)
  const target = useAtomValue(isStoryboardDisabledAtom)
    ? "Director stills (10)"
    : "Shot List (09)"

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
        "--enter-delay": `${frameIndex * FRAME_ENTER_STAGGER_MS}ms`,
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
            className="pointer-events-none absolute top-1.5 left-1.5"
            variant="solid"
          >
            {timestampLabel}
          </Badge>
        </TileNode.Media>
        {/* Fixed 56px caption bar, reserved even when zoomed out so the media keeps its 16:9 frame. */}
        <div className="h-14 shrink-0 overflow-hidden px-2.5 py-1.5">
          {isDetailVisible && (
            <p className="line-clamp-2 text-xs leading-snug text-muted-foreground">
              {frame.caption}
            </p>
          )}
        </div>
      </div>

      {isDetailVisible && (
        <Button
          aria-label={
            isDirectorSelected
              ? `Remove ${title} from the ${target}`
              : `Add ${title} to the ${target}`
          }
          aria-pressed={isDirectorSelected}
          className={cn(
            "absolute top-1.5 right-1.5 transition-[opacity,background-color,color,scale]",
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
      )}
    </div>
  )
})
