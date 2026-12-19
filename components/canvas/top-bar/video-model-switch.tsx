"use client"

import { useAtom, useAtomValue } from "jotai"
import { memo } from "react"

import { mediaProviderAtom, videoModelAtom } from "@/lib/atoms"
import { ProceedIcon, VideoModelIcon } from "@/lib/icons"
import {
  DEFAULT_VIDEO_MODEL,
  resolveVideoModelOption,
  VIDEO_MODEL_OPTIONS,
  type VideoModelId,
  type VideoModelOption,
} from "@/lib/pipeline/constants"

import { buildProviderModelUrl, resolveVideoEndpoint } from "@/lib/provider-links"
import {
  isVideoModelAvailable,
  resolveVideoModelForProvider,
  unavailableReason,
} from "@/lib/pipeline/providers/availability"
import { MEDIA_PROVIDERS } from "@/lib/pipeline/providers/provider-ids"

import { HudPickerPopover, type HudPickerOption } from "./hud-picker-popover"
import { MediaProviderLogo } from "./provider-logos"

function describeVideoModel(option: VideoModelOption): string {
  const mode =
    option.inputMode === "image-to-video" ? "First-frame I2V" : "Multi-ref"
  const voices = option.supportsVoiceReferences ? "Voices" : null
  const delivery = option.supportsDraftUpscale
    ? option.supportedBurstResolutions.includes("4k")
      ? "480p Draft → 1080p & 4K"
      : "480p Draft → 1080p"
    : option.supportedBurstResolutions.includes("4k")
      ? `Direct ${option.directorResolution} & 4K`
      : `Direct ${option.directorResolution}`
  return [mode, voices, delivery].filter(Boolean).join(" · ")
}


/**
 * Top-bar HUD picker for the global video model applied to
 * Step 07 multi-camera bursts and Step 10 Epic Director renders.
 */
export const VideoModelSwitch = memo(function VideoModelSwitch() {
  const [videoModel, setVideoModel] = useAtom(videoModelAtom)
  const provider = useAtomValue(mediaProviderAtom)
  const providerLabel = MEDIA_PROVIDERS[provider].label
  const effectiveModel = resolveVideoModelForProvider(provider, videoModel)
  const activeOption = resolveVideoModelOption(effectiveModel)
  const activeEndpoint = resolveVideoEndpoint(provider, effectiveModel) ?? activeOption.endpointId

  const options: readonly HudPickerOption<VideoModelId>[] =
    VIDEO_MODEL_OPTIONS.map((option) => ({
      badge:
        option.id === DEFAULT_VIDEO_MODEL
          ? "Default"
          : option.supportsDraftUpscale
            ? "Draft → 1080p"
            : `Direct ${option.directorResolution}`,
      description: describeVideoModel(option),
      disabledReason: isVideoModelAvailable(provider, option.id)
        ? undefined
        : unavailableReason(provider),
      label: option.longLabel,
      meta: resolveVideoEndpoint(provider, option.id),
      value: option.id,
    }))

  return (
    <HudPickerPopover
      activeLabel={activeOption.label}
      ariaLabel="AI video model"
      categoryLabel="Video"
      description="Renders Step 05 video sheets, Step 08 multi-camera bursts, Step 11 Director takes, and prompt exports."
      footer={
        <a
          className="focus-ring flex items-center justify-between gap-2 rounded-field bg-secondary/60 px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          href={buildProviderModelUrl(provider, activeEndpoint)}
          rel="noopener noreferrer"
          target="_blank"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <MediaProviderLogo provider={provider} />
            <span className="truncate">
              View {activeOption.longLabel} on {providerLabel}
            </span>
          </span>
          <ProceedIcon aria-hidden="true" className="size-3 shrink-0" />
        </a>
      }
      icon={<VideoModelIcon aria-hidden="true" />}
      onValueChange={setVideoModel}
      options={options}
      scopeBadge="Steps 05 · 08 · 11"
      title="Video model"
      triggerTitle={`Video model: ${activeOption.longLabel} (${providerLabel}: ${activeEndpoint})`}
      value={effectiveModel}
    />
  )
})
