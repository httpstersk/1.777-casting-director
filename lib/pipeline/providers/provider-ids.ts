/** Media generation providers the studio can route image, video, and audio work to. */
export const MEDIA_PROVIDER_IDS = ["fal", "replicate", "pika"] as const

/** Identifier of one media generation provider. */
export type MediaProviderId = (typeof MEDIA_PROVIDER_IDS)[number]

/** Provider used when a request or saved setting names none. */
export const DEFAULT_MEDIA_PROVIDER: MediaProviderId = "fal"

/** Static, client-safe facts about one provider. */
export interface MediaProviderInfo {
  /** Provider dashboard page where credits are viewed or topped up. */
  billingUrl: string
  /** Environment variable names read for the key, in precedence order. */
  envVars: readonly string[]
  /** Where users create an API key. */
  keysUrl: string
  label: string
  /** Provider home page. */
  homeUrl: string
  /** Name of the key (token) as the provider calls it. */
  keyLabel: string
}

export const MEDIA_PROVIDERS: Readonly<Record<MediaProviderId, MediaProviderInfo>> =
  {
    fal: {
      billingUrl: "https://fal.ai/dashboard/usage-billing/credits",
      envVars: ["FAL_API_KEY", "FAL_KEY"],
      homeUrl: "https://fal.ai",
      keyLabel: "API key",
      keysUrl: "https://fal.ai/dashboard/keys",
      label: "fal",
    },
    pika: {
      billingUrl: "https://dev.pika.art",
      envVars: ["PIKA_API_KEY"],
      homeUrl: "https://dev.pika.art",
      keyLabel: "API key",
      keysUrl: "https://dev.pika.art",
      label: "Pika API",
    },
    replicate: {
      billingUrl: "https://replicate.com/account/billing",
      envVars: ["REPLICATE_API_TOKEN"],
      homeUrl: "https://replicate.com",
      keyLabel: "API token",
      keysUrl: "https://replicate.com/account/api-tokens",
      label: "Replicate",
    },
  }

/** Type guard for persisted or untrusted provider ids. */
export function isMediaProviderId(value: unknown): value is MediaProviderId {
  return (
    typeof value === "string" &&
    (MEDIA_PROVIDER_IDS as readonly string[]).includes(value)
  )
}

/** Resolves a persisted or optional value, falling back to {@link DEFAULT_MEDIA_PROVIDER}. */
export function resolveMediaProviderId(value: unknown): MediaProviderId {
  return isMediaProviderId(value) ? value : DEFAULT_MEDIA_PROVIDER
}
