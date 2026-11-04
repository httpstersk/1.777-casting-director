"use client"

import {
  Pause,
  Play,
  SpeakerSimpleHigh,
  SpeakerSimpleSlash,
} from "@phosphor-icons/react"
import { memo, useEffect, useRef, useState } from "react"

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
import { isSafeMediaSrc } from "@/lib/utils"

/** Props for {@link CanvasVideo}. */
export interface CanvasVideoProps {
  /**
   * Whether this video is controlled by the "Play all bursts" monitor wall.
   * Pass `false` for clips that are not one of the six bursts.
   * @default true
   */
  isBurstMonitor?: boolean
  /**
   * Noun used in accessible control labels ("Play burst clip", "Mute draft audio").
   * @default "burst"
   */
  label?: string
  /** Optional poster image URL (the uploaded 16:9 Scene Visual Still). */
  posterUrl?: string | null
  /** Public `/generated/...` URL of the MP4 clip. */
  src: string
}

/**
 * Visibility-aware 16:9 video monitor for the React Flow canvas.
 *
 * - Sets explicit integer `width` and `height` attributes and `loading="lazy"`
 *   with `preload="metadata"` to avoid layout shift and defer offscreen bandwidth.
 * - Uses `IntersectionObserver` and `prefers-reduced-motion` to automatically
 *   pause playback when scrolled off-canvas or when reduced motion is preferred.
 */
export const CanvasVideo = memo(function CanvasVideo({
  isBurstMonitor = true,
  label = "burst",
  posterUrl,
  src,
}: CanvasVideoProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(true)
  const prefersReducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    if (prefersReducedMotion) {
      video.pause()
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        if (entry.isIntersecting) {
          void video.play().catch(() => undefined)
        } else {
          video.pause()
        }
      },
      { threshold: 0.35 }
    )

    observer.observe(video)

    return () => {
      observer.disconnect()
    }
  }, [prefersReducedMotion, src])

  function togglePlay() {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      void video.play().catch(() => undefined)
    } else {
      video.pause()
    }
  }

  function toggleMute() {
    const video = videoRef.current
    if (!video) return
    video.muted = !video.muted
    setIsMuted(video.muted)
  }

  // Defense in depth: never hand an unexpected URL to the DOM, even one that
  // somehow bypassed the server-side SSRF allowlist upstream.
  if (!isSafeMediaSrc(src)) {
    return (
      <div
        aria-label={`${label.charAt(0).toUpperCase()}${label.slice(1)} clip unavailable`}
        className="flex aspect-video w-full items-center justify-center bg-black text-xs text-muted-foreground outline-1 -outline-offset-1 outline-foreground/10"
        role="img"
      >
        Video unavailable
      </div>
    )
  }

  return (
    <div className="group/video relative aspect-video w-full overflow-hidden bg-black outline-1 -outline-offset-1 outline-foreground/10">
      <video
        className="h-full w-full object-cover"
        data-burst-monitor={isBurstMonitor ? "true" : undefined}
        height={360}
        loop
        muted={isMuted}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        playsInline
        poster={posterUrl ?? undefined}
        preload="metadata"
        ref={videoRef}
        src={src}
        width={640}
        {...({ loading: "lazy" } as Record<string, unknown>)}
      />

      <div className="nodrag nopan absolute right-2.5 bottom-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover/video:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
        <button
          aria-label={isPlaying ? `Pause ${label} clip` : `Play ${label} clip`}
          className="inline-flex size-7 items-center justify-center rounded-full bg-foreground text-background transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.95]"
          onClick={(event) => {
            event.stopPropagation()
            togglePlay()
          }}
          type="button"
        >
          {isPlaying ? (
            <Pause aria-hidden="true" className="size-3" weight="fill" />
          ) : (
            <Play aria-hidden="true" className="size-3" weight="fill" />
          )}
        </button>

        <button
          aria-label={isMuted ? `Unmute ${label} audio` : `Mute ${label} audio`}
          className="studio-flat-bar inline-flex size-7 items-center justify-center rounded-full text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.95]"
          onClick={(event) => {
            event.stopPropagation()
            toggleMute()
          }}
          type="button"
        >
          {isMuted ? (
            <SpeakerSimpleSlash aria-hidden="true" className="size-3.5" />
          ) : (
            <SpeakerSimpleHigh aria-hidden="true" className="size-3.5" />
          )}
        </button>
      </div>
    </div>
  )
})
