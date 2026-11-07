"use client"

import { useAtomValue } from "jotai"
import { memo } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { ProgressiveImage } from "@/components/canvas/media/progressive-image"
import { Button } from "@/components/ui/button"
import { burstRunAtom, directorFramesAtom } from "@/lib/atoms"
import { CloseIcon } from "@/lib/icons"
import { MAX_DIRECTOR_FRAMES } from "@/lib/pipeline/constants"

/** Props for {@link SelectedStillsStrip}. */
interface SelectedStillsStripProps {
  /** Locks the remove buttons while a run is in flight. */
  disabled?: boolean
}

/**
 * The stills picked in `07 · Selects`, in `@Image` order, kept visible beside
 * the shot list they storyboard. The remove button deselects a still, which
 * also clears its halo in Selects.
 */
export const SelectedStillsStrip = memo(function SelectedStillsStrip({
  disabled = false,
}: SelectedStillsStripProps) {
  const { toggleDirectorFrame } = useCanvasActions()
  const frames = useAtomValue(directorFramesAtom)
  const sheetCount =
    useAtomValue(burstRunAtom)?.inputs?.characterSheets.length ?? 0

  return (
    <section
      aria-labelledby="canvas-shotlist-stills-label"
      className="shrink-0 space-y-1.5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3
          className="text-xs font-medium text-foreground"
          id="canvas-shotlist-stills-label"
        >
          Selected stills
        </h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {frames.length}/{MAX_DIRECTOR_FRAMES}
          {sheetCount > 0 &&
            frames.length > 0 &&
            ` · @Image ${sheetCount + 1}–${sheetCount + frames.length}`}
        </span>
      </div>

      {frames.length === 0 ? (
        <p className="flex h-14 items-center justify-center rounded-field bg-secondary px-4 text-center text-xs leading-snug text-muted-foreground">
          Use the + on any still in 07 · Selects to add it here.
        </p>
      ) : (
        <ul className="nowheel flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
          {frames.map((frame, index) => (
            <li
              className="group/still relative aspect-video h-14 shrink-0 overflow-hidden rounded-field"
              key={frame.imageUrl}
            >
              <ProgressiveImage
                alt={`Still ${index + 1}: ${frame.caption}`}
                height={90}
                sizes="100px"
                src={frame.imageUrl}
                width={160}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 left-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-xs text-primary-foreground tabular-nums"
              >
                {index + 1}
              </span>
              <Button
                aria-label={`Remove still ${index + 1} (Burst ${frame.burstId})`}
                className="absolute top-1 right-1 opacity-0 transition-[opacity,background-color,color,scale] group-hover/still:opacity-100 focus-visible:opacity-100 disabled:hidden pointer-coarse:opacity-100"
                disabled={disabled}
                onClick={() => toggleDirectorFrame(frame.imageUrl)}
                size="icon-xs"
                type="button"
              >
                <CloseIcon aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
})
