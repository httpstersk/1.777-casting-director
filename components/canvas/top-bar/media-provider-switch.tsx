"use client"

import { useQuery } from "@tanstack/react-query"
import { useAtom } from "jotai"
import { memo } from "react"

import {
  providerBalancesQueryOptions,
  providerKeysQueryOptions,
} from "@/lib/api/casting-api"
import { mediaProviderAtom } from "@/lib/atoms"
import { ProceedIcon } from "@/lib/icons"
import {
  MEDIA_PROVIDER_IDS,
  MEDIA_PROVIDERS,
  type MediaProviderId,
} from "@/lib/pipeline/providers/provider-ids"

import {
  describeActiveProviderBalance,
  describeProviderBalance,
  isBillingForbidden,
} from "@/lib/provider-balance"

import { HudPickerPopover, type HudPickerOption } from "./hud-picker-popover"
import { MediaProviderLogo } from "./provider-logos"

/**
 * Top-bar HUD picker for the provider that runs every generation step.
 * Models and steps the provider does not offer are disabled elsewhere.
 */
export const MediaProviderSwitch = memo(function MediaProviderSwitch() {
  const [provider, setProvider] = useAtom(mediaProviderAtom)
  const { data: statuses } = useQuery(providerKeysQueryOptions())
  const { data: balances } = useQuery(providerBalancesQueryOptions())
  const info = MEDIA_PROVIDERS[provider]
  const activeBalance = describeActiveProviderBalance(balances?.[provider])

  const options: readonly HudPickerOption<MediaProviderId>[] =
    MEDIA_PROVIDER_IDS.map((id) => {
      const status = statuses?.[id]
      return {
        aside: describeProviderBalance(balances?.[id]) || undefined,
        badge: status ? (status.available ? "Key set" : "No key") : undefined,
        badgeTone: status && !status.available ? "destructive" : "quiet",
        description: MEDIA_PROVIDERS[id].description,
        icon: <MediaProviderLogo provider={id} />,
        label: MEDIA_PROVIDERS[id].label,
        value: id,
      }
    })

  return (
    <HudPickerPopover
      activeDetail={activeBalance.text || undefined}
      activeLabel={info.label}
      ariaLabel="Media provider"
      categoryLabel="Provider"
      description="Runs every image, video, voice and 3D step. Switching never changes your saved model choice."
      icon={<MediaProviderLogo provider={provider} />}
      footer={
        <>
          {isBillingForbidden(balances?.[provider]) && (
            <p className="text-xs leading-4 text-muted-foreground">
              This key cannot read billing. Use a {info.label} key with billing
              read permission to see the balance.
            </p>
          )}
          <a
            className="flex items-center justify-between gap-2 rounded-field bg-secondary/60 px-2.5 py-2 text-xs text-muted-foreground focus-ring transition-colors hover:bg-accent hover:text-foreground"
            href={info.billingUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            <span className="truncate">Billing on {info.label}</span>
            <ProceedIcon aria-hidden="true" className="size-3 shrink-0" />
          </a>
        </>
      }
      onValueChange={setProvider}
      options={options}
      title="Media provider"
      triggerTitle={`Media provider: ${info.label}. ${activeBalance.title}`}
      value={provider}
    />
  )
})
