"use client"

import { memo, useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
import { MutedIcon, PauseIcon, PlayIcon, UnmutedIcon } from "@/lib/icons"
import { isSafeMediaSrc } from "@/lib/utils"

/** Props for {@link CanvasVideo}. */
export interface CanvasVideoProps {
  /**
   * Whether this video is controlled by the "Play all bursts" monitor wall.
   * Pass `false` for clips that are not one of the three bursts.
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

let sharedVideoObserver: IntersectionObserver | null = null
const burstMonitorVideos = new Set<HTMLVideoElement>()
const userPausedVideos = new WeakSet<HTMLVideoElement>()

function isCanvasCompact(element: Element): boolean {
  return Boolean(element.closest('[data-canvas-detail="compact"]'))
}

/** Synchronizes and plays every mounted burst monitor video from `0:00`. */
export function playAllBurstVideos(): void {
  for (const video of burstMonitorVideos) {
    userPausedVideos.delete(video)
    video.currentTime = 0
    void video.play().catch(() => undefined)
  }
}

/** Pauses every mounted burst monitor video and remembers the user's pause choice. */
export function pauseAllBurstVideos(): void {
  for (const video of burstMonitorVideos) {
    userPausedVideos.add(video)
    video.pause()
  }
}

function observeCanvasVideo(video: HTMLVideoElement): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {}
  if (!sharedVideoObserver) {
    sharedVideoObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const element = entry.target as HTMLVideoElement
          if (
            entry.isIntersecting &&
            !document.hidden &&
            !userPausedVideos.has(element) &&
            !isCanvasCompact(element)
          ) {
            void element.play().catch(() => undefined)
          } else {
            element.pause()
          }
        }
      },
      { threshold: 0.35 }
    )
  }
  const observer = sharedVideoObserver
  observer.observe(video)
  return () => observer.unobserve(video)
}

/**
 * Visibility-aware 16:9 video monitor for the React Flow canvas.
 *
 * - Sets explicit integer `width` and `height` attributes and `preload="metadata"`
 *   to avoid layout shift and defer offscreen bandwidth.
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

    if (isBurstMonitor) burstMonitorVideos.add(video)

    const cleanupObserver = prefersReducedMotion
      ? (() => {
          video.pause()
          return () => {}
        })()
      : observeCanvasVideo(video)

    return () => {
      cleanupObserver()
      if (isBurstMonitor) burstMonitorVideos.delete(video)
    }
  }, [isBurstMonitor, prefersReducedMotion, src])

  function togglePlay() {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      userPausedVideos.delete(video)
      void video.play().catch(() => undefined)
    } else {
      userPausedVideos.add(video)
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
        className="flex aspect-video w-full items-center justify-center bg-secondary text-xs text-muted-foreground"
        role="img"
      >
        Video unavailable
      </div>
    )
  }

  return (
    <div className="group/video relative aspect-video w-full overflow-hidden bg-media">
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
      />

      <div className="nodrag nopan absolute right-2.5 bottom-2.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover/video:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
        <Button
          aria-label={isPlaying ? `Pause ${label} clip` : `Play ${label} clip`}
          onClick={(event) => {
            event.stopPropagation()
            togglePlay()
          }}
          size="icon-sm"
        >
          {isPlaying ? (
            <PauseIcon aria-hidden="true" weight="fill" />
          ) : (
            <PlayIcon aria-hidden="true" weight="fill" />
          )}
        </Button>

        <Button
          aria-label={isMuted ? `Unmute ${label} audio` : `Mute ${label} audio`}
          onClick={(event) => {
            event.stopPropagation()
            toggleMute()
          }}
          size="icon-sm"
          variant="raised"
        >
          {isMuted ? (
            <MutedIcon aria-hidden="true" />
          ) : (
            <UnmutedIcon aria-hidden="true" />
          )}
        </Button>
      </div>
    </div>
  )
})
