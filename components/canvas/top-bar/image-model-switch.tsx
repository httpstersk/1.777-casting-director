"use client"

import { useAtom, useAtomValue } from "jotai"
import { memo } from "react"

import { imageModelAtom, mediaProviderAtom } from "@/lib/atoms"
import { ImageModelIcon, ProceedIcon } from "@/lib/icons"
import {
  DEFAULT_IMAGE_MODEL,
  IMAGE_MODEL_OPTIONS,
  type ImageModelId,
  type ImageModelOption,
  resolveImageModelOption,
} from "@/lib/pipeline/constants"

import { buildProviderModelUrl, resolveImageEndpoint } from "@/lib/provider-links"
import {
  isImageModelAvailable,
  resolveImageModelForProvider,
  unavailableReason,
} from "@/lib/pipeline/providers/availability"
import { MEDIA_PROVIDERS } from "@/lib/pipeline/providers/provider-ids"

import { HudPickerPopover, type HudPickerOption } from "./hud-picker-popover"
import { MediaProviderLogo } from "./provider-logos"

function describeImageModel(option: ImageModelOption): string {
  const parts = [
    option.sizingMode === "aspect-resolution"
      ? "2K aspect-ratio"
      : "Pixel-sized",
    option.quality ? "High quality" : null,
    option.supportsOutputFormat ? "JPEG & PNG" : null,
  ].filter(Boolean)
  return parts.join(" · ")
}


/**
 * Top-bar HUD picker for the global image edit model applied to
 * casting portraits, character sheets, and 3D previz character front renders.
 */
export const ImageModelSwitch = memo(function ImageModelSwitch() {
  const [imageModel, setImageModel] = useAtom(imageModelAtom)
  const provider = useAtomValue(mediaProviderAtom)
  const providerLabel = MEDIA_PROVIDERS[provider].label
  const effectiveModel = resolveImageModelForProvider(provider, imageModel)
  const activeOption = resolveImageModelOption(effectiveModel)
  const activeEndpoint = resolveImageEndpoint(provider, effectiveModel) ?? activeOption.endpointId

  const options: readonly HudPickerOption<ImageModelId>[] =
    IMAGE_MODEL_OPTIONS.map((option) => ({
      badge: option.id === DEFAULT_IMAGE_MODEL ? "Default" : undefined,
      description: describeImageModel(option),
      disabledReason: isImageModelAvailable(provider, option.id)
        ? undefined
        : unavailableReason(provider),
      label: option.longLabel,
      meta: resolveImageEndpoint(provider, option.id),
      value: option.id,
    }))

  return (
    <HudPickerPopover
      activeLabel={activeOption.label}
      ariaLabel="AI image model"
      categoryLabel="Image"
      description="Renders the 10 casting portraits, 16:9 character sheets, and 3D previz front views."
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
      icon={<ImageModelIcon aria-hidden="true" />}
      onValueChange={setImageModel}
      options={options}
      scopeBadge="Steps 03 · 04 · 07"
      title="Image model"
      triggerTitle={`Image model: ${activeOption.longLabel} (${providerLabel}: ${activeEndpoint})`}
      value={effectiveModel}
    />
  )
})
