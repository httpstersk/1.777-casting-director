"use client"

import { useAtom } from "jotai"
import { memo } from "react"

import { imageModelAtom } from "@/lib/atoms"
import { buildFalModelUrl } from "@/lib/fal-links"
import { ImageModelIcon, ProceedIcon } from "@/lib/icons"
import {
  DEFAULT_IMAGE_MODEL,
  IMAGE_MODEL_OPTIONS,
  type ImageModelId,
  type ImageModelOption,
  resolveImageModelOption,
} from "@/lib/pipeline/constants"

import { HudPickerPopover, type HudPickerOption } from "./hud-picker-popover"
import { FalLogo } from "./provider-logos"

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

const IMAGE_MODEL_PICKER_OPTIONS: readonly HudPickerOption<ImageModelId>[] =
  IMAGE_MODEL_OPTIONS.map((option) => ({
    badge: option.id === DEFAULT_IMAGE_MODEL ? "Default" : undefined,
    description: describeImageModel(option),
    label: option.longLabel,
    meta: option.endpointId,
    value: option.id,
  }))

/**
 * Top-bar HUD picker for the global fal.ai image edit model applied to
 * casting portraits, character sheets, and 3D previz character front renders.
 */
export const ImageModelSwitch = memo(function ImageModelSwitch() {
  const [imageModel, setImageModel] = useAtom(imageModelAtom)
  const activeOption = resolveImageModelOption(imageModel)

  return (
    <HudPickerPopover
      activeLabel={activeOption.label}
      ariaLabel="AI image model"
      categoryLabel="Image"
      description="Renders the 10 casting portraits, 16:9 character sheets, and 3D previz front views."
      footer={
        <a
          className="focus-ring flex items-center justify-between gap-2 rounded-field bg-secondary/60 px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          href={buildFalModelUrl(activeOption.endpointId)}
          rel="noopener noreferrer"
          target="_blank"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <FalLogo />
            <span className="truncate">
              View {activeOption.longLabel} on fal.ai
            </span>
          </span>
          <ProceedIcon aria-hidden="true" className="size-3 shrink-0" />
        </a>
      }
      icon={<ImageModelIcon aria-hidden="true" />}
      onValueChange={setImageModel}
      options={IMAGE_MODEL_PICKER_OPTIONS}
      scopeBadge="Steps 02 · 03 · 06"
      title="Image model"
      triggerTitle={`Image model: ${activeOption.longLabel} (fal: ${activeOption.endpointId})`}
      value={imageModel}
    />
  )
})
