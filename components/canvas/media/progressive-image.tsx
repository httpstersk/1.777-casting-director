"use client"

import Image from "next/image"
import { memo, useState } from "react"

import { cn, isSafeMediaSrc } from "@/lib/utils"

/** Props for {@link ProgressiveImage}. */
export interface ProgressiveImageProps {
  /** Accessible alt text. */
  alt: string
  /** Optional className applied to the `<Image>` element. */
  className?: string
  /** Intrinsic pixel height. */
  height: number
  /** Responsive `sizes` hint so Next.js serves appropriately sized WebP on the canvas. */
  sizes?: string
  /** Image URL (`/generated/...` or `data:` URI). */
  src: string
  /** Intrinsic pixel width. */
  width: number
}

/**
 * Canvas-optimized image component that decodes and smoothly cross-fades in
 * (`opacity` 0 → 1) with a 1px subtle inner outline and zero layout shift.
 */
export const ProgressiveImage = memo(function ProgressiveImage({
  alt,
  className,
  height,
  sizes = "320px",
  src,
  width,
}: ProgressiveImageProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const isLoaded = loadedSrc === src
  const isDataUri = src.startsWith("data:")

  // Defense in depth: never hand an unexpected URL to the DOM, even one that
  // somehow bypassed the server-side SSRF allowlist upstream.
  if (!isSafeMediaSrc(src)) {
    return (
      <div
        aria-label={alt}
        className="flex h-full w-full items-center justify-center bg-secondary/40 text-[10px] text-muted-foreground outline-1 -outline-offset-1 outline-foreground/8"
        role="img"
      >
        Image unavailable
      </div>
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-secondary/40 outline-1 -outline-offset-1 outline-foreground/8">
      {!isLoaded && (
        <div
          aria-hidden="true"
          className="canvas-shimmer-sweep pointer-events-none absolute inset-0"
        />
      )}
      <Image
        alt={alt}
        className={cn(
          "h-full w-full object-cover transition-opacity duration-300 ease-out",
          isLoaded ? "opacity-100" : "opacity-0",
          className
        )}
        decoding="async"
        height={height}
        onLoad={() => setLoadedSrc(src)}
        sizes={sizes}
        src={src}
        unoptimized={isDataUri}
        width={width}
      />
    </div>
  )
})
