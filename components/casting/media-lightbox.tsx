"use client"

import { DownloadSimple, X } from "@phosphor-icons/react"
import Image from "next/image"
import { useEffect, useRef } from "react"

import type { InspectedMediaItem } from "@/lib/atoms"
import { cn } from "@/lib/utils"

/** Props for {@link MediaLightboxRoot}. */
export interface MediaLightboxRootProps {
  /** Currently inspected media item, or `null` when closed. */
  media: InspectedMediaItem | null
  /** Callback invoked when the modal dialog closes. */
  onClose: () => void
}

/**
 * Native HTML `<dialog>` modal lightbox for full-resolution inspection of 3:4
 * Nano Banana Pro portraits and 16:9 Three-Panel Body Composite character sheets.
 */
export function MediaLightboxRoot({ media, onClose }: MediaLightboxRootProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (media && !dialog.open) {
      dialog.showModal()
    } else if (!media && dialog.open) {
      dialog.close()
    }
  }, [media])

  return (
    <dialog
      aria-label={media?.title ?? "Media preview"}
      className="m-auto max-h-[92dvh] w-[min(94vw,1200px)] overflow-hidden rounded-xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-xs"
      onClose={onClose}
      ref={dialogRef}
    >
      {media && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-border/70 px-5 py-3.5">
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold tracking-tight text-foreground">
                {media.title}
              </h2>
              {media.caption && (
                <p className="truncate font-mono text-xs text-muted-foreground">
                  {media.caption}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <a
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 font-mono text-xs text-foreground transition-colors hover:bg-muted"
                download
                href={media.src}
              >
                <DownloadSimple aria-hidden="true" className="size-3.5" />
                <span>Download</span>
              </a>

              <form method="dialog">
                <button
                  aria-label="Close preview"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
                  type="submit"
                  value="close"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </form>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            <div
              className={cn(
                "mx-auto overflow-hidden rounded-lg border border-border/60 bg-black/50",
                media.aspectRatio === "3:4"
                  ? "aspect-[3/4] max-w-[520px]"
                  : "aspect-video max-w-[1080px]"
              )}
            >
              <Image
                alt={media.title}
                className="h-full w-full object-contain"
                height={media.aspectRatio === "3:4" ? 1024 : 1152}
                src={media.src}
                unoptimized
                width={media.aspectRatio === "3:4" ? 768 : 2048}
              />
            </div>

            {media.prompt && (
              <details className="mt-4 rounded-lg border border-border/70 bg-muted/20 p-3.5">
                <summary className="cursor-pointer font-mono text-xs tracking-wider text-muted-foreground uppercase select-none hover:text-foreground">
                  Generation Prompt
                </summary>
                <pre
                  className="mt-2.5 overflow-x-auto font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground/90"
                  tabIndex={0}
                >
                  <code>{media.prompt}</code>
                </pre>
              </details>
            )}
          </div>
        </div>
      )}
    </dialog>
  )
}
