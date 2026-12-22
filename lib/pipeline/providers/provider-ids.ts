/** Media generation providers the studio can route image, video, and audio work to. */
export const MEDIA_PROVIDER_IDS = [
  "fal",
  "replicate",
  "pika",
  "sunra",
  "krea",
] as const

/** Identifier of one media generation provider. */
export type MediaProviderId = (typeof MEDIA_PROVIDER_IDS)[number]

/** Provider used when a request or saved setting names none. Its type stays the literal `"fal"` so remote ids can exclude it. */
export const DEFAULT_MEDIA_PROVIDER = "fal"

/** Every provider except fal, which keeps its own queue code and model catalogs. */
export type RemoteProviderId = Exclude<MediaProviderId, typeof DEFAULT_MEDIA_PROVIDER>

/** Static, client-safe facts about one provider. */
export interface MediaProviderInfo {
  /** Provider dashboard page where credits are viewed or topped up. */
  billingUrl: string
  /** One line for the picker: what the provider covers and what it lacks. */
  description: string
  /** Environment variable names read for the key, in precedence order. */
  envVars: readonly string[]
  /** Where users create an API key. */
  keysUrl: string
  label: string
  /** Provider home page. */
  homeUrl: string
  /** Name of the key (token) as the provider calls it. */
  keyLabel: string
  /** Host suffixes whose hosted outputs and uploads the app may display. */
  mediaHosts: readonly string[]
  /** Link to one model's page on the provider's site. Absent for fal (see `lib/fal-links.ts`). */
  modelUrl?: (endpointId: string) => string
  /** Field in `credentials.json` that stores the UI-saved key. `falApiKey` keeps its original name so saved keys keep working. */
  storedKeyField: string
}

export const MEDIA_PROVIDERS: Readonly<Record<MediaProviderId, MediaProviderInfo>> =
  {
    fal: {
      billingUrl: "https://fal.ai/dashboard/usage-billing/credits",
      description: "Every model and step, including 3D previz and voice cleanup.",
      envVars: ["FAL_API_KEY", "FAL_KEY"],
      homeUrl: "https://fal.ai",
      keyLabel: "API key",
      keysUrl: "https://fal.ai/dashboard/keys",
      label: "fal",
      mediaHosts: ["fal.ai", "fal.media"],
      storedKeyField: "falApiKey",
    },
    krea: {
      billingUrl: "https://www.krea.ai/app/api/billing",
      description:
        "All image and video models, voice design, Kling draft upscale, and 3D previz meshes. No voice cleanup.",
      envVars: ["KREA_API_KEY", "KREA_API_TOKEN"],
      homeUrl: "https://www.krea.ai",
      keyLabel: "API key",
      keysUrl: "https://www.krea.ai/app/api/keys",
      label: "Krea AI",
      mediaHosts: ["krea.ai"],
      modelUrl: (endpointId) => `https://www.krea.ai/app/api/models/${endpointId}`,
      storedKeyField: "kreaApiKey",
    },
    pika: {
      billingUrl: "https://dev.pika.art",
      description:
        "All image and video models plus voice design. No previz meshes or voice cleanup.",
      envVars: ["PIKA_API_KEY"],
      homeUrl: "https://dev.pika.art",
      keyLabel: "API key",
      keysUrl: "https://dev.pika.art",
      label: "Pika API",
      mediaHosts: ["pika.art"],
      modelUrl: () => "https://dev.pika.art/models",
      storedKeyField: "pikaApiKey",
    },
    replicate: {
      billingUrl: "https://replicate.com/account/billing",
      description:
        "Nano Banana 3, Sunburst, Happy Wan, Kling 4.5 and Seedance 2.6. No voices or previz meshes.",
      envVars: ["REPLICATE_API_TOKEN"],
      homeUrl: "https://replicate.com",
      keyLabel: "API token",
      keysUrl: "https://replicate.com/account/api-tokens",
      label: "Replicate",
      mediaHosts: ["replicate.com", "replicate.delivery"],
      modelUrl: (endpointId) => `https://replicate.com/${endpointId}`,
      storedKeyField: "replicateApiToken",
    },
    sunra: {
      billingUrl: "https://platform.sunra.ai/dashboard/billing",
      description:
        "All image and video models plus voice design. No previz meshes or voice cleanup.",
      envVars: ["SUNRA_API_KEY", "SUNRA_KEY"],
      homeUrl: "https://sunra.ai",
      keyLabel: "API key",
      keysUrl: "https://platform.sunra.ai/dashboard/api-tokens",
      label: "Sunra",
      mediaHosts: ["sunra.ai"],
      modelUrl: () => "https://sunra.ai/models",
      storedKeyField: "sunraApiKey",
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

/** Providers that run through an adapter rather than fal's own queue code. */
export const REMOTE_PROVIDER_IDS: readonly RemoteProviderId[] =
  MEDIA_PROVIDER_IDS.filter(
    (id): id is RemoteProviderId => id !== DEFAULT_MEDIA_PROVIDER
  )
