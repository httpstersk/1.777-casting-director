"use client"

import { Plus } from "@phosphor-icons/react"
import type { NodeProps } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { memo } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { TileNode } from "@/components/canvas/tile/tile-node"
import {
  directorIsAtCapAtom,
  getBurstSelectsAtom,
  getDirectorFrameOrderAtom,
} from "@/lib/atoms"
import type { FrameTileNodeData } from "@/lib/canvas/build-graph"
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
        "frame-tile-enter nodrag nopan studio-tile group relative h-full w-full overflow-hidden transition-shadow duration-150",
        isDirectorSelected && "ring-2 ring-foreground"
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
          <span className="pointer-events-none absolute top-1.5 left-1.5 inline-flex h-5 items-center rounded-full bg-foreground/85 px-2 font-dot text-[10px] tracking-wider text-background tabular-nums">
            {timestampLabel}
          </span>
        </TileNode.Media>
        {isDetailVisible && (
          <p className="line-clamp-2 px-2.5 py-1.5 text-[11px] leading-snug text-muted-foreground">
            {frame.caption}
          </p>
        )}
      </button>

      {isDetailVisible && (
        <button
          aria-label={
            isDirectorSelected
              ? `Remove ${title} from Director stills`
              : `Add ${title} to Director stills`
          }
          aria-pressed={isDirectorSelected}
          className={cn(
            "absolute top-1.5 right-1.5 inline-flex size-6 items-center justify-center rounded-full font-dot text-[10px] tabular-nums transition-[background-color,opacity,transform] duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.92] disabled:cursor-not-allowed disabled:opacity-40",
            isDirectorSelected
              ? "bg-foreground text-background"
              : "studio-flat-bar text-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 pointer-coarse:disabled:opacity-40"
          )}
          disabled={isToggleDisabled}
          onClick={() => toggleDirectorFrame(frame.imageUrl)}
          title={
            isToggleDisabled
              ? `Director stills are full (${MAX_DIRECTOR_FRAMES} max)`
              : isDirectorSelected
                ? "Remove from Director (08)"
                : "Add to Director (08)"
          }
          type="button"
        >
          {isDirectorSelected ? (
            <span aria-hidden="true">{directorOrder + 1}</span>
          ) : (
            <Plus aria-hidden="true" className="size-3" weight="bold" />
          )}
        </button>
      )}
    </div>
  )
})
