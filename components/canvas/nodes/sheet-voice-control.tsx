"use client"

import { useAtomValue } from "jotai"
import { type ChangeEvent, memo, useRef, useState } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  CHARACTER_VOICE_ACCEPT,
  VOICE_LIMIT_MESSAGE,
} from "@/hooks/use-character-voices"
import {
  getCharacterVoiceAtom,
  getCharacterVoiceUploadAtom,
  isVoiceLimitReachedAtom,
  mediaProviderAtom,
  providerCapabilitiesAtom,
} from "@/lib/atoms"
import {
  DeleteIcon,
  EnhanceVoiceIcon,
  PauseIcon,
  PlayIcon,
  SwapIcon,
  UploadIcon,
} from "@/lib/icons"
import { unavailableReason } from "@/lib/pipeline/providers/availability"

/** Formats seconds as `m:ss`. */
function formatDuration(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}

/** Props for {@link SheetVoiceControl}. */
export interface SheetVoiceControlProps {
  /** Character name used in accessible labels. */
  label: string
  /** Cast slot the voice belongs to. */
  variantNumber: number
}

/**
 * Footer control of a character sheet tile: add, play, replace, or remove the
 * voice that represents the character in Epic Director renders.
 */
export const SheetVoiceControl = memo(function SheetVoiceControl({
  label,
  variantNumber,
}: SheetVoiceControlProps) {
  const {
    enhanceCharacterVoice,
    removeCharacterVoice,
    toggleEnhancedCharacterVoice,
    uploadCharacterVoice,
  } = useCanvasActions()
  const provider = useAtomValue(mediaProviderAtom)
  const canEnhance = useAtomValue(providerCapabilitiesAtom).voiceCleanup
  const voice = useAtomValue(getCharacterVoiceAtom(variantNumber))
  const upload = useAtomValue(getCharacterVoiceUploadAtom(variantNumber))
  const isVoiceLimitReached = useAtomValue(isVoiceLimitReachedAtom)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)

  const isUploading = upload?.uploading === true
  const isEnhancing = isUploading && upload?.phase === "enhancing"
  const limitReason = !voice && isVoiceLimitReached ? VOICE_LIMIT_MESSAGE : null
  const isUploadedVoice = Boolean(voice && voice.source !== "generated")
  const hasEnhancedVersion = Boolean(
    voice?.enhancedAudioUrl && voice?.originalAudioUrl
  )
  const isUsingEnhanced =
    hasEnhancedVersion && voice?.audioUrl === voice?.enhancedAudioUrl

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    audioRef.current?.pause()
    await uploadCharacterVoice(variantNumber, file)
  }

  function handleEnhanceClick() {
    audioRef.current?.pause()
    void enhanceCharacterVoice(variantNumber)
  }

  function handleToggleEnhanced() {
    audioRef.current?.pause()
    toggleEnhancedCharacterVoice(variantNumber)
  }

  function togglePlayback() {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) void audio.play().catch(() => undefined)
    else audio.pause()
  }

  const picker = (
    <input
      accept={CHARACTER_VOICE_ACCEPT}
      aria-label={`Upload voice for ${label}`}
      className="sr-only"
      disabled={isUploading}
      onChange={handleFileChange}
      ref={fileInputRef}
      tabIndex={-1}
      type="file"
    />
  )

  return (
    <div className="nodrag nopan flex min-w-0 shrink-0 items-center gap-1">
      {picker}

      {upload?.error && (
        <span
          className="max-w-36 truncate text-xs text-destructive"
          role="alert"
          title={upload.error}
        >
          {upload.error}
        </span>
      )}

      {isUploading ? (
        <span className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
          <Spinner size="sm" />
          {isEnhancing ? "Enhancing…" : "Converting…"}
        </span>
      ) : voice ? (
        <>
          <audio
            key={voice.audioUrl}
            onEnded={() => setIsPlaying(false)}
            onPause={() => setIsPlaying(false)}
            onPlay={() => setIsPlaying(true)}
            preload="none"
            ref={audioRef}
            src={voice.audioUrl}
          />
          <Button
            aria-label={`${isPlaying ? "Pause" : "Play"} voice for ${label}`}
            onClick={togglePlayback}
            size="icon-sm"
            title={voice.personaTitle ?? voice.fileName}
            variant="raised"
          >
            {isPlaying ? (
              <PauseIcon aria-hidden="true" />
            ) : (
              <PlayIcon aria-hidden="true" />
            )}
          </Button>
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatDuration(voice.durationSeconds)}
          </span>
          {isUploadedVoice &&
            (hasEnhancedVersion ? (
              <Button
                aria-label={
                  isUsingEnhanced
                    ? `Switch ${label} voice back to original`
                    : `Switch ${label} voice to enhanced`
                }
                aria-pressed={isUsingEnhanced}
                onClick={handleToggleEnhanced}
                size="xs"
                title={
                  isUsingEnhanced
                    ? "Enhanced (VEED Clean Audio + EQ) — click to compare original"
                    : "Original recording — click to use enhanced voice"
                }
                variant={isUsingEnhanced ? "default" : "raised"}
              >
                <EnhanceVoiceIcon aria-hidden="true" />
                <span>{isUsingEnhanced ? "Enhanced" : "Original"}</span>
              </Button>
            ) : (
              <Button
                aria-label={`Enhance uploaded voice for ${label}`}
                disabled={!canEnhance}
                onClick={handleEnhanceClick}
                size="icon-sm"
                title={canEnhance ? "Enhance voice (VEED Clean Audio + EQ)" : `Voice cleanup: ${unavailableReason(provider)}`}
                variant="raised"
              >
                <EnhanceVoiceIcon aria-hidden="true" />
              </Button>
            ))}
          <Button
            aria-label={`Replace voice for ${label}`}
            onClick={() => fileInputRef.current?.click()}
            size="icon-sm"
            title="Replace voice"
            variant="raised"
          >
            <SwapIcon aria-hidden="true" />
          </Button>
          <Button
            aria-label={`Remove voice for ${label}`}
            onClick={() => removeCharacterVoice(variantNumber)}
            size="icon-sm"
            title="Remove voice"
            variant="raised"
          >
            <DeleteIcon aria-hidden="true" />
          </Button>
        </>
      ) : (
        <Button
          aria-label={`Add voice for ${label}`}
          disabled={limitReason !== null}
          onClick={() => fileInputRef.current?.click()}
          size="sm"
          title={
            limitReason ?? "Add an MP3, WAV, or M4A voice (2 to 30 seconds)"
          }
          variant="raised"
        >
          <UploadIcon aria-hidden="true" />
          Add voice
        </Button>
      )}
    </div>
  )
})
