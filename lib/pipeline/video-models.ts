/** Default output resolution passed to multi-resolution video models for Step 07 bursts. */
export const DEFAULT_BURST_VIDEO_RESOLUTION = "1080p" as const

/** Ordered output resolutions selectable in Step 07 · Bursts (`480p` uses draft mode on draft-capable models; `4k` matches fal.ai's enum). */
export const BURST_VIDEO_RESOLUTIONS = [
  "480p",
  "720p",
  DEFAULT_BURST_VIDEO_RESOLUTION,
  "4k",
] as const

/** Output resolution tier sent to fal.ai video models for 5-second burst clips. */
export type BurstVideoResolution = (typeof BURST_VIDEO_RESOLUTIONS)[number]

/** Display option for one segment of the Step 07 Bursts resolution switcher. */
export interface BurstVideoResolutionOption {
  /** Whether this tier enables draft mode (`draft: true` / `draft_id`) on draft-capable models. */
  draft: boolean
  /** Stable identifier sent to fal.ai (`480p`, `720p`, `1080p`, or `4k`). */
  id: BurstVideoResolution
  /** Short label rendered inside the segmented control and tile badge. */
  label: string
  /** Concise tooltip explaining the speed and quality trade-off. */
  title: string
}

/** Canonical options for the Step 07 · Bursts resolution segmented control. */
export const BURST_VIDEO_RESOLUTION_OPTIONS: readonly BurstVideoResolutionOption[] =
  [
    {
      draft: true,
      id: "480p",
      label: "480p Draft",
      title: "480p Draft — Fastest draft mode (upscalable to 1080p)",
    },
    {
      draft: false,
      id: "720p",
      label: "720p",
      title: "720p — Faster generation, balanced quality",
    },
    {
      draft: false,
      id: "1080p",
      label: "1080p",
      title: "1080p — High quality (default)",
    },
    {
      draft: false,
      id: "4k",
      label: "4K",
      title: "4K — Highest quality, slower generation",
    },
  ] as const

const BURST_VIDEO_RESOLUTION_OPTION_BY_ID: Readonly<
  Record<BurstVideoResolution, BurstVideoResolutionOption>
> = Object.fromEntries(
  BURST_VIDEO_RESOLUTION_OPTIONS.map((option) => [option.id, option])
) as Record<BurstVideoResolution, BurstVideoResolutionOption>

/** Type guard for persisted or untrusted {@link BurstVideoResolution} values. */
export function isBurstVideoResolution(
  value: unknown
): value is BurstVideoResolution {
  return (
    typeof value === "string" &&
    (BURST_VIDEO_RESOLUTIONS as readonly string[]).includes(value)
  )
}

/** Returns `true` when the burst resolution runs draft-capable video models in draft mode. */
export function isBurstVideoDraftResolution(
  resolution: BurstVideoResolution
): boolean {
  return BURST_VIDEO_RESOLUTION_OPTION_BY_ID[resolution].draft
}

/** Resolves a persisted or optional burst resolution, falling back to {@link DEFAULT_BURST_VIDEO_RESOLUTION}. */
export function resolveBurstVideoResolution(
  value: unknown
): BurstVideoResolution {
  return isBurstVideoResolution(value) ? value : DEFAULT_BURST_VIDEO_RESOLUTION
}

/** Formats a {@link BurstVideoResolution} for display (e.g. `"480p"` → `"480p Draft"`, `"4k"` → `"4K"`). */
export function formatBurstVideoResolution(
  resolution: BurstVideoResolution
): string {
  return BURST_VIDEO_RESOLUTION_OPTION_BY_ID[resolution].label
}

/** How a fal.ai video endpoint accepts visual guidance. */
export type VideoModelInputMode = "image-to-video" | "reference"

/** How a fal.ai video endpoint expects image and audio references to be tagged in prompts. */
export type VideoModelPromptSyntax =
  | "at-tags"
  | "plain-words"
  | "start-frame-only"

/** JSON-compatible provider option values accepted by `@ai-sdk/fal`'s `providerOptions.fal`. */
export type FalVideoProviderOptions = Record<
  string,
  boolean | number | string | string[]
>

/** Declarative fal.ai request payload contract for a selectable video model endpoint. */
export interface VideoModelFalSchema {
  /** Whether the endpoint accepts `aspect_ratio` (and `aspectRatio` in `@ai-sdk/fal`). */
  acceptsAspectRatio: boolean
  /** Optional boolean field controlling audio generation (`"generate_audio"` or `"audio"`). */
  audioToggleParam?: "audio" | "generate_audio"
  /** Field name for reference audio URLs when voice references are supported. */
  audioUrlsParam?: "audio_urls" | "reference_audio_urls"
  /** Whether `duration` is serialized as a string (`"15"`) or an integer (`15`). */
  durationFormat: "integer" | "string"
  /** Field name for visual reference input(s). */
  imageInputParam: "image_urls" | "reference_image_urls" | "start_image_url"
  /** Maximum combined duration (seconds) across all attached reference videos. */
  maxCombinedVideoSeconds?: number
  /** Optional ceiling on attached reference images enforced by the endpoint. */
  maxReferenceImages?: number
  /** Maximum number of attached reference video clips (`0` when video references are unsupported). */
  maxVideoReferences: number
  /** Maximum number of attached reference audio clips (`0` when voice references are unsupported). */
  maxVoiceReferences: number
  /** Optional static provider fields always sent with every request (e.g. `{ task: "reference" }`). */
  staticParams?: Readonly<Record<string, boolean | number | string>>
  /** Whether the endpoint expects an explicit boolean `draft` flag alongside `resolution`. */
  supportsDraftFlag: boolean
  /** Field name for reference video URLs when video references are supported. */
  videoUrlsParam?: "reference_video_urls" | "video_urls"
}

/** Default video model used for Step 07 Bursts and Step 10 Epic Director. */
export const DEFAULT_VIDEO_MODEL = "seedance-2.6" as const

/** Selectable video model identifiers (Step 07 Bursts and Step 10 Epic Director). */
export const VIDEO_MODEL_IDS = [
  DEFAULT_VIDEO_MODEL,
  "happy-wan",
  "muse-video-2",
  "kling-4.5",
] as const

/** Video model identifier selectable from the top-bar HUD picker. */
export type VideoModelId = (typeof VIDEO_MODEL_IDS)[number]

/** Display and fal.ai request configuration for one selectable video model. */
export interface VideoModelOption {
  /** Fallback Step 07 burst resolution when the user's preferred tier is unsupported by this model. */
  defaultBurstResolution: BurstVideoResolution
  /** Resolution used when Step 10 Epic Director renders on this model. */
  directorResolution: BurstVideoResolution
  /** Primary fal.ai endpoint identifier for the model. */
  endpointId: string
  /** Declarative fal.ai request payload schema for this endpoint. */
  falSchema: VideoModelFalSchema
  /** Stable identifier sent to the API routes. */
  id: VideoModelId
  /** Whether the endpoint accepts multi-image references or a first frame (`start_image_url`). */
  inputMode: VideoModelInputMode
  /** Short label rendered inside the HUD trigger and badges. */
  label: string
  /** Longer label used in pickers, tooltips, and status messages. */
  longLabel: string
  /** Reference-tag syntax expected in prompts dispatched to this endpoint. */
  promptSyntax: VideoModelPromptSyntax
  /** Ordered Step 07 burst resolutions supported by this model. */
  supportedBurstResolutions: readonly BurstVideoResolution[]
  /** Whether `480p` runs in draft mode and returns a `draft_id` completable at `1080p`. */
  supportsDraftUpscale: boolean
  /** Whether the model accepts character video sheet references (`video_urls` / `reference_video_urls`). */
  supportsVideoReferences: boolean
  /** Whether the model accepts uploaded character voice audio references. */
  supportsVoiceReferences: boolean
}

/**
 * Options for the global video-model switch. Applied to Step 07 multi-camera
 * bursts, single-burst regeneration, Step 10 Epic Director renders, Director
 * chat takes, and Prompts-only exports.
 */
export const VIDEO_MODEL_OPTIONS: readonly VideoModelOption[] = [
  {
    defaultBurstResolution: "1080p",
    directorResolution: "1080p",
    endpointId: "bytedance/seedance-2.6/reference-to-video",
    falSchema: {
      acceptsAspectRatio: true,
      audioToggleParam: "generate_audio",
      audioUrlsParam: "audio_urls",
      durationFormat: "string",
      imageInputParam: "image_urls",
      maxCombinedVideoSeconds: 30,
      maxReferenceImages: 30,
      maxVideoReferences: 10,
      maxVoiceReferences: 10,
      staticParams: { task: "reference" },
      supportsDraftFlag: false,
      videoUrlsParam: "video_urls",
    },
    id: "seedance-2.6",
    inputMode: "reference",
    label: "Seedance 2.6",
    longLabel: "Seedance 2.6",
    promptSyntax: "at-tags",
    supportedBurstResolutions: ["720p", "1080p", "4k"],
    supportsDraftUpscale: false,
    supportsVideoReferences: true,
    supportsVoiceReferences: true,
  },
  {
    defaultBurstResolution: "1080p",
    directorResolution: "1080p",
    endpointId: "alibaba/happy-wan/reference-to-video",
    falSchema: {
      acceptsAspectRatio: true,
      audioToggleParam: "audio",
      audioUrlsParam: "reference_audio_urls",
      durationFormat: "integer",
      imageInputParam: "reference_image_urls",
      maxCombinedVideoSeconds: 45,
      maxReferenceImages: 50,
      maxVideoReferences: 10,
      maxVoiceReferences: 10,
      supportsDraftFlag: false,
      videoUrlsParam: "reference_video_urls",
    },
    id: "happy-wan",
    inputMode: "reference",
    label: "HappyWan",
    longLabel: "HappyWan",
    promptSyntax: "plain-words",
    supportedBurstResolutions: ["480p", "720p", "1080p"],
    supportsDraftUpscale: false,
    supportsVideoReferences: true,
    supportsVoiceReferences: true,
  },
  {
    defaultBurstResolution: "720p",
    directorResolution: "720p",
    endpointId: "meta/muse-video-2/reference-to-video",
    falSchema: {
      acceptsAspectRatio: true,
      audioUrlsParam: "reference_audio_urls",
      durationFormat: "integer",
      imageInputParam: "reference_image_urls",
      maxReferenceImages: 20,
      maxVideoReferences: 0,
      maxVoiceReferences: 5,
      supportsDraftFlag: false,
    },
    id: "muse-video-2",
    inputMode: "reference",
    label: "Muse Video 2",
    longLabel: "Muse Video 2",
    promptSyntax: "at-tags",
    supportedBurstResolutions: ["720p"],
    supportsDraftUpscale: false,
    supportsVideoReferences: false,
    supportsVoiceReferences: true,
  },
  {
    defaultBurstResolution: "1080p",
    directorResolution: "480p",
    endpointId: "kling/v4.5-preview/image-to-video",
    falSchema: {
      acceptsAspectRatio: false,
      durationFormat: "integer",
      imageInputParam: "start_image_url",
      maxReferenceImages: 1,
      maxVideoReferences: 0,
      maxVoiceReferences: 0,
      supportsDraftFlag: false,
    },
    id: "kling-4.5",
    inputMode: "image-to-video",
    label: "Kling 4.5",
    longLabel: "Kling 4.5",
    promptSyntax: "start-frame-only",
    supportedBurstResolutions: ["480p", "1080p"],
    supportsDraftUpscale: true,
    supportsVideoReferences: false,
    supportsVoiceReferences: false,
  },
] as const

const VIDEO_MODEL_OPTION_BY_ID: Readonly<Record<VideoModelId, VideoModelOption>> =
  Object.fromEntries(
    VIDEO_MODEL_OPTIONS.map((option) => [option.id, option])
  ) as Record<VideoModelId, VideoModelOption>

/**
 * Partner namespace prefixes derived from {@link VIDEO_MODEL_OPTIONS} for
 * endpoints mounted directly at `https://queue.fal.run/<partner>/...` rather
 * than under `/fal-ai/`.
 */
export const VIDEO_MODEL_PARTNER_QUEUE_PREFIXES: readonly string[] = Array.from(
  new Set(
    VIDEO_MODEL_OPTIONS.map((option) => option.endpointId.split("/")[0])
      .filter(
        (namespace): namespace is string =>
          Boolean(namespace) && namespace !== "fal-ai"
      )
      .map((namespace) => `${namespace}/`)
  )
)

/** Type guard for persisted or untrusted {@link VideoModelId} values. */
export function isVideoModelId(value: unknown): value is VideoModelId {
  return (
    typeof value === "string" &&
    (VIDEO_MODEL_IDS as readonly string[]).includes(value)
  )
}

/** Resolves a persisted or optional video model value, falling back to {@link DEFAULT_VIDEO_MODEL}. */
export function resolveVideoModelId(value: unknown): VideoModelId {
  return isVideoModelId(value) ? value : DEFAULT_VIDEO_MODEL
}

/** Looks up the option for a video model id, defaulting to {@link DEFAULT_VIDEO_MODEL}. */
export function resolveVideoModelOption(id?: VideoModelId): VideoModelOption {
  return VIDEO_MODEL_OPTION_BY_ID[resolveVideoModelId(id)]
}

/**
 * Resolves a burst resolution against `videoModel`'s supported tiers, falling
 * back to the model's {@link VideoModelOption.defaultBurstResolution} when the
 * requested tier is unavailable on that model (e.g. `"480p"` on Seedance 2.6,
 * `"4k"` on HappyWan, `"1080p"` on Muse Video 2, or `"720p"`/`"4k"` on Kling 4.5).
 */
export function resolveBurstVideoResolutionForModel(
  resolution: unknown,
  videoModel?: VideoModelId
): BurstVideoResolution {
  const normalized = resolveBurstVideoResolution(resolution)
  const modelOption = resolveVideoModelOption(videoModel)
  return modelOption.supportedBurstResolutions.includes(normalized)
    ? normalized
    : modelOption.defaultBurstResolution
}

/**
 * Returns `true` when `resolution` runs `videoModel` in draft mode
 * (producing a `draft_id` completable at `1080p`).
 */
export function isBurstVideoDraftResolutionForModel(
  resolution: BurstVideoResolution,
  videoModel?: VideoModelId
): boolean {
  const modelOption = resolveVideoModelOption(videoModel)
  return modelOption.supportsDraftUpscale && isBurstVideoDraftResolution(resolution)
}

/**
 * Returns the Step 07 resolution segmented-control options supported by
 * `videoModel`, with model-accurate labels (`"480p Draft"` when draft-to-1080p
 * completion is supported, `"480p"` otherwise).
 */
export function getBurstVideoResolutionOptionsForModel(
  videoModel?: VideoModelId
): readonly BurstVideoResolutionOption[] {
  const modelOption = resolveVideoModelOption(videoModel)
  return BURST_VIDEO_RESOLUTION_OPTIONS.filter((option) =>
    modelOption.supportedBurstResolutions.includes(option.id)
  ).map((option) => {
    if (option.id !== "480p") return option
    if (modelOption.supportsDraftUpscale) {
      return {
        ...option,
        draft: true,
        label: "480p Draft",
        title: `480p Draft — Fastest ${modelOption.longLabel} draft mode (upscalable to 1080p)`,
      }
    }
    return {
      ...option,
      draft: false,
      label: "480p",
      title: `480p — Fastest ${modelOption.longLabel} generation`,
    }
  })
}

/**
 * Formats a {@link BurstVideoResolution} for display on a tile rendered by
 * `videoModel` (or with/without draft capability).
 */
export function formatBurstVideoResolutionForModel(
  resolution: BurstVideoResolution,
  videoModel?: VideoModelId
): string {
  if (
    resolution === "480p" &&
    !resolveVideoModelOption(videoModel).supportsDraftUpscale
  ) {
    return "480p"
  }
  return formatBurstVideoResolution(resolution)
}

/**
 * Caps an ordered reference-image array to the endpoint ceiling for
 * reference-to-video models (e.g. 20 images on Muse Video 2). Single-frame I2V
 * models receive the full list unchanged so prompt role remapping can identify
 * character sheets vs. scene frames before extracting `start_image_url`.
 */
export function capReferenceImagesForVideoModel(
  orderedReferenceImages: readonly string[],
  videoModel?: VideoModelId
): readonly string[] {
  const modelOption = resolveVideoModelOption(videoModel)
  if (
    modelOption.inputMode === "reference" &&
    modelOption.falSchema.maxReferenceImages !== undefined
  ) {
    return orderedReferenceImages.slice(0, modelOption.falSchema.maxReferenceImages)
  }
  return orderedReferenceImages
}

/** Inputs for {@link buildFalVideoProviderOptions}. */
export interface BuildFalVideoProviderOptionsInput<AspectRatio extends string> {
  aspectRatio: AspectRatio
  audioUrls?: readonly string[]
  draft: boolean
  durationSeconds: number
  generateAudio: boolean
  orderedReferenceImages: readonly string[]
  resolution: BurstVideoResolution
  startImageUrl?: string
  videoModel: VideoModelId
  videoUrls?: readonly string[]
}

/**
 * Builds the fal.ai `providerOptions.fal` payload and optional `aspectRatio`
 * directly from the target model's {@link VideoModelFalSchema}.
 */
export function buildFalVideoProviderOptions<AspectRatio extends string>(
  options: BuildFalVideoProviderOptionsInput<AspectRatio>
): {
  aspectRatio?: AspectRatio
  falOptions: FalVideoProviderOptions
} {
  const {
    aspectRatio,
    audioUrls = [],
    draft,
    durationSeconds,
    generateAudio,
    orderedReferenceImages,
    resolution,
    startImageUrl,
    videoModel,
    videoUrls = [],
  } = options
  const { falSchema } = resolveVideoModelOption(videoModel)

  const falOptions: FalVideoProviderOptions = {
    ...(falSchema.acceptsAspectRatio ? { aspect_ratio: aspectRatio } : {}),
    ...(falSchema.supportsDraftFlag ? { draft } : {}),
    duration:
      falSchema.durationFormat === "string"
        ? String(durationSeconds)
        : durationSeconds,
    ...(falSchema.audioToggleParam
      ? { [falSchema.audioToggleParam]: generateAudio }
      : {}),
    resolution,
    ...(falSchema.staticParams ?? {}),
  }

  if (falSchema.imageInputParam === "start_image_url") {
    const resolvedStartImageUrl = startImageUrl ?? orderedReferenceImages[0]
    if (resolvedStartImageUrl) {
      falOptions.start_image_url = resolvedStartImageUrl
    }
  } else {
    const cappedImages =
      falSchema.maxReferenceImages !== undefined
        ? orderedReferenceImages.slice(0, falSchema.maxReferenceImages)
        : [...orderedReferenceImages]
    falOptions[falSchema.imageInputParam] = cappedImages
  }

  if (falSchema.audioUrlsParam && falSchema.maxVoiceReferences > 0) {
    const cappedAudioUrls = audioUrls.slice(0, falSchema.maxVoiceReferences)
    if (cappedAudioUrls.length > 0) {
      falOptions[falSchema.audioUrlsParam] = cappedAudioUrls
    }
  }

  if (falSchema.videoUrlsParam && falSchema.maxVideoReferences > 0) {
    const cappedVideoUrls = videoUrls.slice(0, falSchema.maxVideoReferences)
    if (cappedVideoUrls.length > 0) {
      falOptions[falSchema.videoUrlsParam] = cappedVideoUrls
    }
  }

  return {
    aspectRatio: falSchema.acceptsAspectRatio ? aspectRatio : undefined,
    falOptions,
  }
}
