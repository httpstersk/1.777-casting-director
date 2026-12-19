"use client"

import { useQuery } from "@tanstack/react-query"
import { useAtom } from "jotai"
import { memo } from "react"

import { providerKeysQueryOptions } from "@/lib/api/casting-api"
import { mediaProviderAtom } from "@/lib/atoms"
import {
  MEDIA_PROVIDER_IDS,
  MEDIA_PROVIDERS,
  type MediaProviderId,
} from "@/lib/pipeline/providers/provider-ids"

import { HudPickerPopover, type HudPickerOption } from "./hud-picker-popover"
import { MediaProviderLogo } from "./provider-logos"

const PROVIDER_DESCRIPTIONS: Readonly<Record<MediaProviderId, string>> = {
  fal: "Every model and step, including 3D previz and voice cleanup.",
  pika: "All image and video models plus voice design. No previz meshes or voice cleanup.",
  replicate:
    "Nano Banana 3, Sunburst, Happy Wan, Kling 4.5 and Seedance 2.6. No voices or previz meshes.",
}

/**
 * Top-bar HUD picker for the provider that runs every generation step.
 * Models and steps the provider does not offer are disabled elsewhere.
 */
export const MediaProviderSwitch = memo(function MediaProviderSwitch() {
  const [provider, setProvider] = useAtom(mediaProviderAtom)
  const { data: statuses } = useQuery(providerKeysQueryOptions())
  const info = MEDIA_PROVIDERS[provider]

  const options: readonly HudPickerOption<MediaProviderId>[] =
    MEDIA_PROVIDER_IDS.map((id) => {
      const status = statuses?.[id]
      return {
        badge: status ? (status.available ? "Key set" : "No key") : undefined,
        badgeTone: status && !status.available ? "destructive" : "quiet",
        description: PROVIDER_DESCRIPTIONS[id],
        icon: <MediaProviderLogo provider={id} />,
        label: MEDIA_PROVIDERS[id].label,
        value: id,
      }
    })

  return (
    <HudPickerPopover
      activeLabel={info.label}
      ariaLabel="Media provider"
      categoryLabel="Provider"
      description="Runs every image, video, voice and 3D step. Switching never changes your saved model choice."
      icon={<MediaProviderLogo provider={provider} />}
      onValueChange={setProvider}
      options={options}
      title="Media provider"
      triggerTitle={`Media provider: ${info.label}`}
      value={provider}
    />
  )
})
