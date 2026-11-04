"use client"

import type { NodeProps } from "@xyflow/react"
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
  getBurstSelectsAtom,
  getDirectorFrameOrderAtom,
} from "@/lib/atoms"
import type { FrameTileNodeData } from "@/lib/canvas/build-graph"
import { AddIcon } from "@/lib/icons"
import { MAX_DIRECTOR_FRAMES } from "@/lib/pipeline/constants"
import { cn } from "@/lib/utils"

const FRAME_ENTER_STAGGER_MS = 60

/**
 * Step 07 · A single still picked by the Frame Selects Editor. Click opens the
 * full-resolution lightbox with the editor's slate caption; the corner toggle
 * adds the still to the Step 08 Epic Director's references.
 */
export const FrameTileNode = memo(function FrameTileNode({ data }: NodeProps) {
  const { burstId, frameIndex } = data as FrameTileNodeData

  const { openLightbox, toggleDirectorFrame } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()
  const selects = useAtomValue(getBurstSelectsAtom(burstId))
  const frame = selects?.frames[frameIndex]

  const directorOrder = useAtomValue(
    getDirectorFrameOrderAtom(frame?.imageUrl ?? "")
  )
  const isDirectorAtCap = useAtomValue(directorIsAtCapAtom)

  if (!frame) return null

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
      <button
        aria-label={`${title} at ${timestampLabel}: ${frame.caption}`}
        className="flex h-full w-full flex-col overflow-hidden text-left transition-transform duration-150 active:scale-[0.98]"
        onClick={() =>
          openLightbox({
            aspectRatio: "16:9",
            caption: `${timestampLabel} · ${frame.caption}`,
            src: frame.imageUrl,
            title,
          })
        }
        type="button"
      >
        <TileNode.Media>
          <ProgressiveImage
            alt={frame.caption}
            height={480}
            sizes="208px"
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
        {isDetailVisible && (
          <p className="line-clamp-2 px-2.5 py-1.5 text-xs leading-snug text-muted-foreground">
            {frame.caption}
          </p>
        )}
      </button>

      {isDetailVisible && (
        <Button
          aria-label={
            isDirectorSelected
              ? `Remove ${title} from Director stills`
              : `Add ${title} to Director stills`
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
              ? `Director stills are full (${MAX_DIRECTOR_FRAMES} max)`
              : isDirectorSelected
                ? "Remove from Director (08)"
                : "Add to Director (08)"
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
