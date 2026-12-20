"use client"

import { useAtomValue } from "jotai"
import { type ChangeEvent, memo, useRef, useState } from "react"

import { useCanvasActions } from "@/components/canvas/canvas-actions-context"
import { VoiceAccentPicker } from "@/components/canvas/nodes/voice-accent-picker"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  CHARACTER_VOICE_ACCEPT,
  VOICE_LIMIT_MESSAGE,
} from "@/hooks/use-character-voices"
import {
  getCharacterVoiceAccentAtom,
  getCharacterVoiceAtom,
  getCharacterVoiceUploadAtom,
  isVoiceLimitReachedAtom,
  mediaProviderAtom,
  providerCapabilitiesAtom,
  getVoiceAuditionAtom,
} from "@/lib/atoms"
import {
  AuditionIcon,
  CheckIcon,
  DeleteIcon,
  EnhanceVoiceIcon,
  PauseIcon,
  PlayIcon,
  RegenerateIcon,
  UploadIcon,
  VoiceIcon,
} from "@/lib/icons"
import { unavailableReason } from "@/lib/pipeline/providers/availability"
import type { VoiceDesignOption } from "@/lib/pipeline/types"
import { cn } from "@/lib/utils"
import { isVoiceAuditionBusy } from "@/lib/video-sheets/machine"

/** Formats seconds as `m:ss`. */
function formatDuration(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`
}

/** Props for {@link VoiceAuditionPanel}. */
export interface VoiceAuditionPanelProps {
  /** Whether the character has a ready 16:9 image sheet to design a voice from. */
  hasReadySheet: boolean
  /** Character display label for accessible controls. */
  label: string
  /** Cast slot (`1`–`21`). */
  variantNumber: number
}

/**
 * Compact per-character voice binding & Seed Audio 1.5 audition panel inside
 * Step 04 · Video Sheets. Shows the currently bound voice (uploaded or
 * designed), lets the user upload audio or invent 3 contrasting persona-first
 * voice options (`A`, `B`, `C`), preview them one at a time, retry any failed
 * synthesis, and pick the best match.
 */
export const VoiceAuditionPanel = memo(function VoiceAuditionPanel({
  hasReadySheet,
  label,
  variantNumber,
}: VoiceAuditionPanelProps) {
  const {
    designCharacterVoices,
    enhanceCharacterVoice,
    removeCharacterVoice,
    retryVoiceOption,
    selectVoiceOption,
    setCharacterVoiceAccent,
    toggleEnhancedCharacterVoice,
    uploadCharacterVoice,
  } = useCanvasActions()

  const provider = useAtomValue(mediaProviderAtom)
  const canEnhance = useAtomValue(providerCapabilitiesAtom).voiceCleanup
  const voice = useAtomValue(getCharacterVoiceAtom(variantNumber))
  const voiceAccent = useAtomValue(getCharacterVoiceAccentAtom(variantNumber))
  const upload = useAtomValue(getCharacterVoiceUploadAtom(variantNumber))
  const audition = useAtomValue(getVoiceAuditionAtom(variantNumber))
  const isVoiceLimitReached = useAtomValue(isVoiceLimitReachedAtom)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const audioElementsRef = useRef(new Map<string, HTMLAudioElement>())
  const [playingKey, setPlayingKey] = useState<string | null>(null)

  const isUploading = upload?.uploading === true
  const isEnhancing = isUploading && upload?.phase === "enhancing"
  const isAuditionBusy = isVoiceAuditionBusy(audition)
  const limitReason = !voice && isVoiceLimitReached ? VOICE_LIMIT_MESSAGE : null
  const hasOptions = (audition?.options.length ?? 0) > 0
  const isUploadedVoice = Boolean(voice && voice.source !== "generated")
  const hasEnhancedVersion = Boolean(
    voice?.enhancedAudioUrl && voice?.originalAudioUrl
  )
  const isUsingEnhanced =
    hasEnhancedVersion && voice?.audioUrl === voice?.enhancedAudioUrl

  function registerAudio(key: string, element: HTMLAudioElement | null) {
    if (element) {
      audioElementsRef.current.set(key, element)
    } else {
      audioElementsRef.current.delete(key)
    }
  }

  function pauseAllAudio(exceptKey?: string) {
    for (const [key, audio] of audioElementsRef.current.entries()) {
      if (key !== exceptKey && !audio.paused) {
        audio.pause()
      }
    }
  }

  function toggleAudio(key: string) {
    const audio = audioElementsRef.current.get(key)
    if (!audio) return
    if (audio.paused) {
      pauseAllAudio(key)
      void audio.play().catch(() => undefined)
    } else {
      audio.pause()
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    pauseAllAudio()
    await uploadCharacterVoice(variantNumber, file)
  }

  function renderOptionRow(option: VoiceDesignOption) {
    const audioKey = `option:${option.optionId}`
    const isPlaying = playingKey === audioKey
    const isReady = option.status === "ready" && Boolean(option.audioUrl)
    const isGenerating = option.status === "generating"
    const isError = option.status === "error"
    const isSelected =
      audition?.selectedOptionId === option.optionId ||
      (Boolean(option.audioUrl) && voice?.audioUrl === option.audioUrl)

    const tooltip = [
      `${option.optionId} · ${option.title}`,
      option.personaDescription,
      `Sample: "${option.sampleLine}"`,
    ].join("\n\n")

    return (
      <div
        className={cn(
          "flex items-center gap-1.5 rounded-inset px-2 py-1 transition-colors",
          isSelected ? "bg-raised" : "bg-card/80 hover:bg-card"
        )}
        key={option.optionId}
        title={tooltip}
      >
        {isReady && option.audioUrl && (
          <audio
            onEnded={() =>
              setPlayingKey((prev) => (prev === audioKey ? null : prev))
            }
            onPause={() =>
              setPlayingKey((prev) => (prev === audioKey ? null : prev))
            }
            onPlay={() => setPlayingKey(audioKey)}
            preload="none"
            ref={(el) => registerAudio(audioKey, el)}
            src={option.audioUrl}
          />
        )}

        <Button
          aria-label={
            isPlaying
              ? `Pause voice option ${option.optionId} (${option.title}) for ${label}`
              : `Play voice option ${option.optionId} (${option.title}) for ${label}`
          }
          className="shrink-0"
          disabled={!isReady}
          onClick={() => toggleAudio(audioKey)}
          size="icon-xs"
          variant={isPlaying ? "default" : "raised"}
        >
          {isGenerating ? (
            <Spinner size="xs" />
          ) : isPlaying ? (
            <PauseIcon aria-hidden="true" weight="fill" />
          ) : (
            <PlayIcon aria-hidden="true" weight="fill" />
          )}
        </Button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
              {option.optionId}
            </span>
            <span className="truncate text-xs font-medium text-foreground">
              {option.title}
            </span>
            {isReady && option.durationSeconds !== undefined && (
              <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                {formatDuration(option.durationSeconds)}
              </span>
            )}
          </div>
          <p
            className={cn(
              "truncate text-[11px]",
              isError ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {isError
              ? (option.error ?? "Synthesis failed")
              : option.personaDescription}
          </p>
        </div>

        {isError ? (
          <Button
            aria-label={`Retry voice option ${option.optionId} for ${label}`}
            onClick={() =>
              void retryVoiceOption(variantNumber, option.optionId)
            }
            size="xs"
            variant="raised"
          >
            <RegenerateIcon aria-hidden="true" />
            <span>Retry</span>
          </Button>
        ) : (
          <Button
            aria-label={
              isSelected
                ? `Voice option ${option.optionId} selected for ${label}`
                : `Use voice option ${option.optionId} (${option.title}) for ${label}`
            }
            disabled={!isReady || (limitReason !== null && !isSelected)}
            onClick={() => selectVoiceOption(variantNumber, option.optionId)}
            size="xs"
            title={
              limitReason && !isSelected
                ? limitReason
                : isSelected
                  ? "Selected voice"
                  : `Use ${option.title}`
            }
            variant={isSelected ? "default" : "secondary"}
          >
            {isSelected && <CheckIcon aria-hidden="true" />}
            <span>{isSelected ? "Selected" : "Use"}</span>
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden rounded-inset bg-secondary/75 p-2">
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

      {/* Voice summary + action bar */}
      <div className="flex shrink-0 items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          {isUploading ? (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Spinner size="xs" />
              <span>
                {isEnhancing ? "Enhancing voice…" : "Uploading voice…"}
              </span>
            </span>
          ) : voice ? (
            <>
              <audio
                key={voice.audioUrl}
                onEnded={() =>
                  setPlayingKey((prev) => (prev === "bound" ? null : prev))
                }
                onPause={() =>
                  setPlayingKey((prev) => (prev === "bound" ? null : prev))
                }
                onPlay={() => setPlayingKey("bound")}
                preload="none"
                ref={(el) => registerAudio("bound", el)}
                src={voice.audioUrl}
              />
              <Button
                aria-label={`${playingKey === "bound" ? "Pause" : "Play"} bound voice for ${label}`}
                onClick={() => toggleAudio("bound")}
                size="icon-xs"
                title={voice.personaDescription ?? voice.fileName}
                variant={playingKey === "bound" ? "default" : "raised"}
              >
                {playingKey === "bound" ? (
                  <PauseIcon aria-hidden="true" weight="fill" />
                ) : (
                  <PlayIcon aria-hidden="true" weight="fill" />
                )}
              </Button>
              <span
                className="truncate text-xs font-medium text-foreground"
                title={
                  voice.personaDescription
                    ? `${voice.personaTitle ?? voice.fileName}\n\n${voice.personaDescription}`
                    : voice.fileName
                }
              >
                {voice.personaTitle ?? voice.fileName}
              </span>
              <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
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
                    className="shrink-0"
                    onClick={() => {
                      pauseAllAudio()
                      toggleEnhancedCharacterVoice(variantNumber)
                    }}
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
                    className="shrink-0"
                    onClick={() => {
                      pauseAllAudio()
                      void enhanceCharacterVoice(variantNumber)
                    }}
                    size="xs"
                    title={canEnhance ? "Enhance voice (VEED Clean Audio + EQ)" : `Voice cleanup: ${unavailableReason(provider)}`}
                    variant="raised"
                  >
                    <EnhanceVoiceIcon aria-hidden="true" />
                    <span>Enhance</span>
                  </Button>
                ))}
              <Button
                aria-label={`Remove voice for ${label}`}
                onClick={() => {
                  pauseAllAudio()
                  removeCharacterVoice(variantNumber)
                }}
                size="icon-xs"
                title="Remove bound voice"
                variant="ghost"
              >
                <DeleteIcon aria-hidden="true" />
              </Button>
            </>
          ) : (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <VoiceIcon aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">No voice bound</span>
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            aria-label={
              hasOptions
                ? `Re-roll 3 voice options for ${label}`
                : `Design 3 voice options for ${label}`
            }
            disabled={!hasReadySheet || isAuditionBusy}
            onClick={() => void designCharacterVoices(variantNumber)}
            size="xs"
            title={
              !hasReadySheet
                ? "Wait for the Step 04 image sheet first"
                : "Invent 3 character-first voices with Seed Audio 1.5"
            }
            variant={voice ? "secondary" : "default"}
          >
            {isAuditionBusy ? (
              <Spinner size="xs" />
            ) : (
              <AuditionIcon aria-hidden="true" />
            )}
            <span>{hasOptions ? "Re-roll" : "Design 3 voices"}</span>
          </Button>
          <Button
            aria-label={`Upload custom voice for ${label}`}
            disabled={isUploading || limitReason !== null}
            onClick={() => fileInputRef.current?.click()}
            size="icon-xs"
            title={limitReason ?? "Upload custom voice (MP3, WAV, or M4A)"}
            variant="raised"
          >
            <UploadIcon aria-hidden="true" />
          </Button>
        </div>
      </div>

      {upload?.error && (
        <p
          className="shrink-0 truncate text-[11px] text-destructive"
          role="alert"
          title={upload.error}
        >
          {upload.error}
        </p>
      )}

      {/* Per-character voice accent override */}
      <VoiceAccentPicker
        disabled={isAuditionBusy}
        label={label}
        onChange={(nextAccent) =>
          setCharacterVoiceAccent(variantNumber, nextAccent)
        }
        value={voiceAccent}
      />

      {/* Audition body */}
      {hasOptions ? (
        <div className="nowheel flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
          {audition!.options.map(renderOptionRow)}
        </div>
      ) : audition?.status === "directing" ? (
        <div className="flex flex-1 items-center gap-2 rounded-inset bg-card/70 px-2.5 py-2 text-xs text-muted-foreground">
          <Spinner size="xs" />
          <span className="text-shimmer truncate">
            {audition.message ??
              "Voice Designer is imagining 3 personas from the sheet…"}
          </span>
        </div>
      ) : audition?.status === "error" ? (
        <div className="flex flex-1 items-center justify-between gap-2 rounded-inset bg-destructive/10 px-2.5 py-2 text-xs text-destructive">
          <span className="truncate" title={audition.error}>
            {audition.error ?? "Voice design failed."}
          </span>
          <Button
            onClick={() => void designCharacterVoices(variantNumber)}
            size="xs"
            variant="raised"
          >
            Retry
          </Button>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-between gap-2 rounded-inset bg-card/60 px-2.5 py-2 text-[11px] leading-4 text-muted-foreground">
          <span>
            {voice
              ? voice.source === "generated"
                ? "Designed with Seed Audio 1.5. Re-roll anytime or upload audio."
                : hasEnhancedVersion
                  ? "Enhanced with VEED Clean Audio + EQ. Toggle Original to compare, or design 3 voices."
                  : "Uploaded voice ready. Enhance to clean noise & muffled tone, or design 3 Seed Audio 1.5 options."
              : "Invent 3 contrasting voices via Seed Audio 1.5 (person-first, no sliders), or upload your own."}
          </span>
          <Badge className="shrink-0" variant="quiet">
            Seed Audio 1.5
          </Badge>
        </div>
      )}
    </div>
  )
})
