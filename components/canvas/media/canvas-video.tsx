"use client"

import {
  Pause,
  Play,
  SpeakerSimpleHigh,
  SpeakerSimpleSlash,
} from "@phosphor-icons/react"
import { memo, useEffect, useRef, useState } from "react"

/** Props for {@link CanvasVideo}. */
export interface CanvasVideoProps {
  /** Optional poster image URL (the uploaded 16:9 Scene Visual Still). */
  posterUrl?: string | null
  /** Public `/generated/bursts/...` URL of the 5-second MP4 clip. */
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
  posterUrl,
  src,
}: CanvasVideoProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(true)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    )

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        if (entry.isIntersecting && !reducedMotionQuery.matches) {
          void video.play().catch(() => undefined)
        } else {
          video.pause()
        }
      },
      { threshold: 0.35 }
    )

    observer.observe(video)

    const handleMotionPrefChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        video.pause()
      }
    }
    reducedMotionQuery.addEventListener("change", handleMotionPrefChange)

    return () => {
      observer.disconnect()
      reducedMotionQuery.removeEventListener("change", handleMotionPrefChange)
    }
  }, [src])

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

  return (
    <div className="group/video relative aspect-video w-full overflow-hidden bg-black outline-1 -outline-offset-1 outline-foreground/10">
      <video
        className="h-full w-full object-cover"
        data-burst-monitor="true"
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

      <div className="nodrag nopan absolute right-2.5 bottom-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover/video:opacity-100 focus-within:opacity-100">
        <button
          aria-label={isPlaying ? "Pause burst clip" : "Play burst clip"}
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
          aria-label={isMuted ? "Unmute burst audio" : "Mute burst audio"}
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
