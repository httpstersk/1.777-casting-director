"use client"

import { DownloadSimple, X } from "@phosphor-icons/react"
import Image from "next/image"
import { useEffect, useId, useRef } from "react"

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
import type { InspectedMediaItem } from "@/lib/atoms"
import { cn, isSafeMediaSrc } from "@/lib/utils"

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
  const titleId = useId()
  const prefersReducedMotion = usePrefersReducedMotion()
  // Defense in depth: never hand an unexpected URL to the DOM or an `<a download>`
  // link, even one that somehow bypassed the server-side SSRF allowlist upstream.
  const isSafeSrc = media !== null && isSafeMediaSrc(media.src)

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
      aria-labelledby={titleId}
      className="studio-flat-bar studio-lightbox m-auto max-h-[92dvh] w-[min(94vw,1200px)] overflow-hidden rounded-[28px] p-0 text-card-foreground backdrop:bg-black/85"
      onClick={(event) => {
        // Clicking the backdrop (outside the dialog's own content box) closes it,
        // matching the expected modal behavior for a native `<dialog>`.
        if (event.target === dialogRef.current) dialogRef.current?.close()
      }}
      onClose={onClose}
      ref={dialogRef}
    >
      {media && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
            <div className="min-w-0">
              <h2
                className="truncate text-lg font-bold tracking-[-0.03em] text-foreground"
                id={titleId}
              >
                {media.title}
              </h2>
              {media.caption && (
                <p className="truncate font-dot text-xs tracking-wider text-muted-foreground uppercase">
                  {media.caption}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isSafeSrc && (
                <a
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-foreground px-4 text-xs font-semibold text-background transition-opacity hover:opacity-85"
                  download
                  href={media.src}
                >
                  <DownloadSimple aria-hidden="true" className="size-3.5" />
                  <span>Download</span>
                </a>
              )}

              <form method="dialog">
                <button
                  aria-label="Close preview"
                  className="inline-flex size-9 items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-accent"
                  type="submit"
                  value="close"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </form>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            <div
              className={cn(
                "mx-auto overflow-hidden rounded-[20px] bg-secondary",
                media.aspectRatio === "3:4"
                  ? "aspect-[3/4] max-w-[520px]"
                  : "aspect-video max-w-[1080px]"
              )}
            >
              {!isSafeSrc ? (
                <div
                  aria-label="Media unavailable"
                  className="flex h-full w-full items-center justify-center text-xs text-muted-foreground"
                  role="img"
                >
                  Media unavailable
                </div>
              ) : media.kind === "video" ? (
                <video
                  autoPlay={!prefersReducedMotion}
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
              <details className="mt-4 rounded-2xl bg-secondary p-4">
                <summary className="cursor-pointer font-dot text-xs tracking-wider text-muted-foreground uppercase select-none hover:text-foreground">
                  Prompt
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
