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
 * Nano Banana Pro portraits, 16:9 Three-Panel Body Composite character sheets,
 * and 5-second Seedance 2.5 Draft burst videos.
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
      className="m-auto max-h-[92dvh] w-[min(94vw,1200px)] overflow-hidden rounded-md border border-border bg-card p-0 text-card-foreground backdrop:bg-black/60"
      onClose={onClose}
      ref={dialogRef}
    >
      {media && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3">
            <div className="min-w-0">
              <h2 className="truncate text-sm font-medium text-foreground">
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
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs text-foreground transition-colors hover:bg-secondary"
                download
                href={media.src}
              >
                <DownloadSimple aria-hidden="true" className="size-3.5" />
                <span>Download</span>
              </a>

              <form method="dialog">
                <button
                  aria-label="Close preview"
                  className="inline-flex size-8 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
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
                "mx-auto overflow-hidden rounded-md border border-border bg-secondary/40",
                media.aspectRatio === "3:4"
                  ? "aspect-[3/4] max-w-[520px]"
                  : "aspect-video max-w-[1080px]"
              )}
            >
              {media.kind === "video" ? (
                <video
                  autoPlay
                  className="h-full w-full bg-black object-contain"
                  controls
                  height={720}
                  loop
                  muted
                  playsInline
                  poster={media.posterUrl ?? undefined}
                  preload="metadata"
                  src={media.src}
                  width={1280}
                />
              ) : (
                <Image
                  alt={media.title}
                  className="h-full w-full object-contain"
                  height={media.aspectRatio === "3:4" ? 1024 : 1152}
                  src={media.src}
                  unoptimized
                  width={media.aspectRatio === "3:4" ? 768 : 2048}
                />
              )}
            </div>

            {media.prompt && (
              <details className="mt-4 rounded-md border border-border bg-secondary/30 p-3.5">
                <summary className="cursor-pointer font-mono text-xs text-muted-foreground select-none hover:text-foreground">
                  Prompt
                </summary>
                <pre
                  className="mt-2.5 overflow-x-auto font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground"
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
