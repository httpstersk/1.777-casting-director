"use client"

import type { NodeProps } from "@xyflow/react"
import { useAtomValue } from "jotai"
import { type CSSProperties, memo } from "react"

import {
  useCanvasActions,
  useCanvasDetailVisible,
} from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { TileNode } from "@/components/canvas/tile/tile-node"
import { getBurstSelectsAtom } from "@/lib/atoms"
import type { FrameTileNodeData } from "@/lib/canvas/build-graph"

const FRAME_ENTER_STAGGER_MS = 60

/**
 * Step 07 · A single still picked by the Frame Selects Editor. Click opens the
 * full-resolution lightbox with the editor's slate caption.
 */
export const FrameTileNode = memo(function FrameTileNode({ data }: NodeProps) {
  const { burstId, frameIndex } = data as FrameTileNodeData

  const { openLightbox } = useCanvasActions()
  const isDetailVisible = useCanvasDetailVisible()
  const selects = useAtomValue(getBurstSelectsAtom(burstId))
  const frame = selects?.frames[frameIndex]

  if (!frame) return null

  const timestampLabel = `${frame.timestampSeconds.toFixed(2)}s`
  const title = `Burst ${burstId} · Select ${frameIndex + 1}`

  return (
    <button
      aria-label={`${title} at ${timestampLabel}: ${frame.caption}`}
      className="frame-tile-enter nodrag nopan studio-tile group flex h-full w-full flex-col overflow-hidden text-left transition-transform duration-150 active:scale-[0.98]"
      onClick={() =>
        openLightbox({
          aspectRatio: "16:9",
          caption: `${timestampLabel} · ${frame.caption}`,
          src: frame.imageUrl,
          title,
        })
      }
      style={
        {
          "--enter-delay": `${frameIndex * FRAME_ENTER_STAGGER_MS}ms`,
        } as CSSProperties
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
  )
})
