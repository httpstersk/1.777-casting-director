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
  /** Serve the original image as-is without Next.js downscaling or recompression. */
  unoptimized?: boolean
  /** Intrinsic pixel width. */
  width: number
}

/**
 * Canvas-optimized image component that decodes and smoothly cross-fades in
 * (`opacity` 0 → 1) with zero layout shift.
 */
export const ProgressiveImage = memo(function ProgressiveImage({
  alt,
  className,
  height,
  sizes = "320px",
  src,
  unoptimized = false,
  width,
}: ProgressiveImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const isDataUri = src.startsWith("data:")
  const isLoaded = isDataUri || loadedSrc === src
  const isFailed = failedSrc === src
  const shouldSkipOptimization = unoptimized || isDataUri
  const hasDataBackdrop =
    !isLoaded &&
    loadedSrc !== null &&
    loadedSrc.startsWith("data:") &&
    src.startsWith("/generated/")

  // Defense in depth: never hand an unexpected URL to the DOM, even one that
  // somehow bypassed the server-side SSRF allowlist upstream.
  if (!isSafeMediaSrc(src) || isFailed) {
    return (
      <div
        aria-label={alt}
        className="flex h-full w-full items-center justify-center bg-secondary text-xs text-muted-foreground"
        role="img"
      >
        Image unavailable
      </div>
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-secondary">
      {hasDataBackdrop && (
        // Keep the instant data URI upload preview painted while the persisted URL loads.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt=""
          aria-hidden="true"
          className={cn(
            "absolute inset-0 h-full w-full object-cover",
            className
          )}
          src={loadedSrc}
        />
      )}
      {!isLoaded && !hasDataBackdrop && (
        <div aria-hidden="true" className="canvas-shimmer-sweep" />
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
        onError={() => setFailedSrc(src)}
        onLoad={() => setLoadedSrc(src)}
        ref={(img) => {
          if (img && img.complete && img.naturalWidth > 0 && loadedSrc !== src) {
            setLoadedSrc(src)
          }
        }}
        sizes={shouldSkipOptimization ? undefined : sizes}
        src={src}
        unoptimized={shouldSkipOptimization}
        width={width}
      />
    </div>
  )
})
