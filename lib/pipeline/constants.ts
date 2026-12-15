import type { BurstId, FaceVariantInputItem } from "./types"

/**
 * Byte ceiling shared by {@link MAX_UPLOAD_BYTES} and {@link MAX_DATA_URI_LENGTH}.
 * Declared once, ahead of the alphabetized exports below, so both derived
 * constants can reference it regardless of their export order.
 */
const UPLOAD_BYTE_LIMIT = 25 * 1024 * 1024

/**
 * Canonical generated-media category folder names, declared once ahead of
 * the alphabetized exports below so {@link CATEGORY_SUBDIRECTORY_MAP},
 * {@link DEFAULT_MEDIA_CATEGORY}, {@link GENERATED_MEDIA_CATEGORIES}, and
 * {@link MediaCategory} can all share the same values regardless of export order.
 */
const MEDIA_CATEGORY_VALUES = {
  Bursts: "04-bursts",
  Director: "06-director",
  Previz: "07-previz",
  Selects: "05-selects",
  Sheets: "03-sheets",
  Uploads: "01-uploads",
  Variants: "02-variants",
} as const

/** Maximum number of tool-loop steps permitted per agent invocation. */
export const AGENT_MAX_STEPS = 10

/** Maximum permitted character length for a user-supplied fal.ai API key. */
export const FAL_API_KEY_MAX_LENGTH = 512

/** Default OpenAI model identifier used for studio agents (override via `OPENAI_AGENT_MODEL`). */
export const AGENT_MODEL_ID = "gpt-5.6-terra" as const

/** Default studio agent backend provider (`openai` direct API). */
export const DEFAULT_AGENT_PROVIDER = "openai" as const

/** Selectable studio agent backend providers. */
export const AGENT_PROVIDER_IDS = [DEFAULT_AGENT_PROVIDER, "codex"] as const

/** Studio agent backend provider identifier selectable via env or the top-bar switch. */
export type AgentProviderId = (typeof AGENT_PROVIDER_IDS)[number]

/** Display option for one segment of the agent-provider segmented control. */
export interface AgentProviderOption {
  /** Stable identifier sent to the agent API routes. */
  id: AgentProviderId
  /** Short label rendered inside the segmented control. */
  label: string
  /** Longer label used in tooltips and diagnostics. */
  longLabel: string
}

/** Options for the global studio agent provider switch. */
export const AGENT_PROVIDER_OPTIONS: readonly AgentProviderOption[] = [
  {
    id: "openai",
    label: "OpenAI API",
    longLabel: "OpenAI API (OPENAI_API_KEY)",
  },
  {
    id: "codex",
    label: "Codex",
    longLabel: "Local Codex App Server (ChatGPT subscription)",
  },
] as const

/** Type guard for persisted or untrusted {@link AgentProviderId} values. */
export function isAgentProviderId(value: unknown): value is AgentProviderId {
  return (
    typeof value === "string" &&
    (AGENT_PROVIDER_IDS as readonly string[]).includes(value)
  )
}

/** Resolves the server default agent provider from `AGENT_PROVIDER`, defaulting to {@link DEFAULT_AGENT_PROVIDER}. */
export function resolveDefaultAgentProvider(): AgentProviderId {
  const configured = process.env.AGENT_PROVIDER?.trim().toLowerCase()
  return isAgentProviderId(configured) ? configured : DEFAULT_AGENT_PROVIDER
}

/** Resolves the effective agent provider from an optional per-request override or `AGENT_PROVIDER`. */
export function resolveAgentProvider(requested?: unknown): AgentProviderId {
  return isAgentProviderId(requested)
    ? requested
    : resolveDefaultAgentProvider()
}

/** Returns `OPENAI_AGENT_MODEL` when set, otherwise falls back to {@link AGENT_MODEL_ID}. */
export function resolveAgentModelId(): string {
  const override = process.env.OPENAI_AGENT_MODEL?.trim()
  return override || AGENT_MODEL_ID
}

/** Returns `CODEX_BIN` when set, otherwise falls back to `"codex"` on `PATH`. */
export function resolveCodexBinaryPath(): string {
  const override = process.env.CODEX_BIN?.trim()
  return override || "codex"
}

/** Returns `CODEX_AGENT_MODEL` when set, or `undefined` to use Codex's subscription default model. */
export function resolveCodexModelId(): string | undefined {
  const override = process.env.CODEX_AGENT_MODEL?.trim()
  return override || undefined
}

/** Returns `CODEX_REASONING_EFFORT` when set, or `undefined` to use Codex's default effort. */
export function resolveCodexReasoningEffort(): string | undefined {
  const override = process.env.CODEX_REASONING_EFFORT?.trim()
  return override || undefined
}

/** Remote hostname suffixes trusted as sources for `https:` media references. */
export const ALLOWED_REMOTE_MEDIA_HOST_SUFFIXES = [
  "fal.ai",
  "fal.media",
] as const

/** Canonical metadata for the six 5-second Seedance 2.5 Draft bursts, ordered alphabetically by title. */
export const BURST_DEFINITIONS = [
  {
    burstId: "A",
    grammar: "3D Orbit",
    subtitle: "Locked-off positions on a 3D sphere",
    title: "3D Orbit",
  },
  {
    burstId: "B",
    grammar: "Camera",
    subtitle: "Super 8, 16mm, 35mm, IMAX & digital",
    title: "Camera",
  },
  {
    burstId: "C",
    grammar: "Angle",
    subtitle: "Low, eye-level, and overhead",
    title: "Elevation",
  },
  {
    burstId: "D",
    grammar: "Focal length",
    subtitle: "24mm to 135mm optical punch",
    title: "Focal Length",
  },
  {
    burstId: "E",
    grammar: "Framing",
    subtitle: "Wide to extreme close-up",
    title: "Framing",
  },
  {
    burstId: "F",
    grammar: "Occlusion",
    subtitle: "Foreground reveal into hold",
    title: "Occlusion",
  },
] as const satisfies ReadonlyArray<{
  burstId: BurstId
  grammar: string
  subtitle: string
  title: string
}>

/** Ordered burst identifiers derived from {@link BURST_DEFINITIONS}, used for schema validation. */
export const BURST_IDS = BURST_DEFINITIONS.map((burst) => burst.burstId) as [
  BurstId,
  ...BurstId[],
]

/** Burst methods enabled by default for new threads (only Framing is active). */
export const DEFAULT_ENABLED_BURST_IDS: readonly BurstId[] = ["E"]

/** Deduplicates and orders burst IDs in canonical alphabetical `A`–`F` order (may be empty). */
export function sortBurstIds(ids: readonly BurstId[]): BurstId[] {
  const allowed = new Set<string>(ids)
  return BURST_IDS.filter((burstId) => allowed.has(burstId))
}

/** Deduplicates and orders burst IDs in canonical `A`–`F` order, falling back to {@link DEFAULT_ENABLED_BURST_IDS} when empty. */
export function normalizeBurstIds(ids?: readonly BurstId[]): BurstId[] {
  const sorted = ids ? sortBurstIds(ids) : []
  return sorted.length > 0 ? sorted : [...DEFAULT_ENABLED_BURST_IDS]
}

/** Maximum character length permitted for a burst prompt passed as read-only editor context. */
export const BURST_PROMPT_CONTEXT_MAX_LENGTH = 8_000

/** Maximum character length permitted for a single burst video prompt. */
export const BURST_PROMPT_MAX_LENGTH = 4_000

/** Minimum character length required for a single burst video prompt. */
export const BURST_PROMPT_MIN_LENGTH = 20

/** Aspect ratio enforced for all Seedance 2.5 Draft burst videos. */
export const BURST_VIDEO_ASPECT_RATIO = "16:9" as const

/** Maximum concurrent Seedance 2.5 video jobs dispatched in parallel. */
export const BURST_VIDEO_CONCURRENCY = 3

/** Total number of available 5-second burst methods in {@link BURST_DEFINITIONS}. */
export const BURST_VIDEO_COUNT = BURST_DEFINITIONS.length

/** Fixed clip duration in seconds for every Seedance 2.5 burst video. */
export const BURST_VIDEO_DURATION_SECONDS = 5

/** Ordered fal.ai video model identifiers to try for Seedance 2.5 Draft generation. */
export const BURST_VIDEO_FALLBACK_MODEL_IDS = [
  "bytedance/seedance-2.5/us/reference-to-video",
  "bytedance/seedance-2.5/reference-to-video",
  "bytedance/seedance-2.0/fast/reference-to-video",
] as const

/** Polling interval in milliseconds while awaiting fal.ai video queue completion. */
export const BURST_VIDEO_POLL_INTERVAL_MS = 5_000

/** Maximum polling timeout in milliseconds for a single Seedance 2.5 burst video. */
export const BURST_VIDEO_POLL_TIMEOUT_MS = 300_000

/** Output resolution produced when a 480p Seedance 2.5 burst draft is completed. */
export const BURST_UPSCALE_RESOLUTION = "1080p" as const

/** Default output resolution passed to Seedance 2.5 for multi-camera burst coverage. */
export const DEFAULT_BURST_VIDEO_RESOLUTION = "1080p" as const

/** Ordered output resolutions selectable in Step 07 · Bursts (`480p` uses Seedance 2.5 draft mode; `4k` matches fal.ai's enum). */
export const BURST_VIDEO_RESOLUTIONS = [
  "480p",
  "720p",
  DEFAULT_BURST_VIDEO_RESOLUTION,
  "4k",
] as const

/** Output resolution tier sent to Seedance 2.5 for 5-second burst clips. */
export type BurstVideoResolution = (typeof BURST_VIDEO_RESOLUTIONS)[number]

/** Display option for one segment of the Step 07 Bursts resolution switcher. */
export interface BurstVideoResolutionOption {
  /** Whether this tier enables Seedance 2.5 draft mode (`draft: true`). */
  draft: boolean
  /** Stable identifier sent to fal.ai Seedance 2.5 (`480p`, `720p`, `1080p`, or `4k`). */
  id: BurstVideoResolution
  /** Short label rendered inside the segmented control and tile badge. */
  label: string
  /** Concise tooltip explaining the speed and quality trade-off. */
  title: string
}

/** Options for the Step 07 · Bursts resolution segmented control. */
export const BURST_VIDEO_RESOLUTION_OPTIONS: readonly BurstVideoResolutionOption[] =
  [
    {
      draft: true,
      id: "480p",
      label: "480p Draft",
      title: "480p Draft — Fastest Seedance 2.5 draft mode",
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

/** Returns `true` when the burst resolution runs Seedance 2.5 in draft mode (`draft: true`). */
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

/** Maximum character length permitted for the Camera Report look line sent to the Epic Director. */
export const CAMERA_LOOK_LINE_MAX_LENGTH = 800

/** Default vividness / avant-gardeness tier for Step 02 Face Variation Casting. */
export const DEFAULT_CASTING_VIVIDNESS = "medium" as const

/** Ordered vividness / avant-gardeness tiers selectable in Step 01 · Reference. */
export const CASTING_VIVIDNESS_LEVELS = [
  "low",
  DEFAULT_CASTING_VIVIDNESS,
  "high",
  "extreme",
] as const

/** Vividness / avant-gardeness tier governing casting facial features, wardrobe, and (at extreme) accessories. */
export type CastingVividness = (typeof CASTING_VIVIDNESS_LEVELS)[number]

/** Display option for one segment of the Step 01 Vividness segmented control. */
export interface CastingVividnessOption {
  /** Stable identifier sent to `POST /api/casting-variants` and persisted per thread. */
  id: CastingVividness
  /** Short label rendered inside the segmented control. */
  label: string
  /** Concise tooltip explaining how far this tier pushes features, wardrobe, and styling. */
  title: string
}

/**
 * Options for the Step 01 · Reference vividness segmented control.
 * Ordered from grounded everyday casting (`low`) to maximalist avant-garde
 * with tattoos, piercings, and statement accessories (`extreme`).
 */
export const CASTING_VIVIDNESS_OPTIONS: readonly CastingVividnessOption[] = [
  {
    id: "low",
    label: "Low",
    title: "Grounded, natural facial features and everyday lived-in wardrobe",
  },
  {
    id: "medium",
    label: "Medium",
    title:
      "Distinct character styling, subtle facial shifts, and expressive wardrobe",
  },
  {
    id: "high",
    label: "High",
    title:
      "Avant-garde facial reshaping, bold hair and makeup, and sculptural wardrobe",
  },
  {
    id: "extreme",
    label: "Extreme",
    title:
      "Maximalist avant-garde features and wardrobe, plus tattoos, piercings, and accessories",
  },
] as const

/** Type guard for persisted or untrusted {@link CastingVividness} values. */
export function isCastingVividness(value: unknown): value is CastingVividness {
  return (
    typeof value === "string" &&
    (CASTING_VIVIDNESS_LEVELS as readonly string[]).includes(value)
  )
}

/** Resolves a persisted or optional vividness value, falling back to {@link DEFAULT_CASTING_VIVIDNESS}. */
export function resolveCastingVividness(value: unknown): CastingVividness {
  return isCastingVividness(value) ? value : DEFAULT_CASTING_VIVIDNESS
}

/** Canonical mapping from legacy bare-name categories to their numbered subfolder. */
export const CATEGORY_SUBDIRECTORY_MAP: Readonly<Record<string, string>> = {
  bursts: MEDIA_CATEGORY_VALUES.Bursts,
  director: MEDIA_CATEGORY_VALUES.Director,
  previz: MEDIA_CATEGORY_VALUES.Previz,
  selects: MEDIA_CATEGORY_VALUES.Selects,
  sheets: MEDIA_CATEGORY_VALUES.Sheets,
  uploads: MEDIA_CATEGORY_VALUES.Uploads,
  variants: MEDIA_CATEGORY_VALUES.Variants,
}

/** Aspect ratio for the 16:9 Three-Panel Body Composite character sheet. */
export const CHARACTER_SHEET_ASPECT_RATIO = "16:9" as const

/** Pixel height for the 16:9 Three-Panel Body Composite rendered on pixel-dimension image models. */
export const CHARACTER_SHEET_HEIGHT = 1152

/** Quality tier passed to image models that accept an explicit `quality` parameter (GPT Image 2.6 Sunburst). */
export const CHARACTER_SHEET_QUALITY = "high" as const

/** Resolution tier for the 16:9 Three-Panel Body Composite on aspect+resolution image models. */
export const CHARACTER_SHEET_RESOLUTION = "2K" as const

/** Pixel width for the 16:9 Three-Panel Body Composite rendered on pixel-dimension image models. */
export const CHARACTER_SHEET_WIDTH = 2048

/** Aspect ratios supported by reference-guided image generation in the studio. */
export type ImageAspectRatio = "1:1" | "3:4" | "16:9"

/** File formats requested from fal.ai image edit models that honor `output_format`. */
export type ImageOutputFormat = "jpeg" | "png"

/** Resolution tiers forwarded to aspect+resolution fal.ai image models such as Nano Banana 3. */
export type ImageResolutionTier = "1K" | "2K" | "4K"

/** How a fal.ai image edit endpoint expresses output dimensions. */
export type ImageModelSizingMode = "aspect-resolution" | "pixel-dimensions"

/** Default image model used for casting portraits, character sheets, and 3D previz front renders. */
export const DEFAULT_IMAGE_MODEL = "nano-banana-3" as const

/** Selectable image model identifiers (face variants, character sheets, and previz front renders). */
export const IMAGE_MODEL_IDS = [
  DEFAULT_IMAGE_MODEL,
  "seedream",
  "sunburst",
] as const

/** Image model identifier selectable from the top-bar segmented control. */
export type ImageModelId = (typeof IMAGE_MODEL_IDS)[number]

/** Display and fal.ai request configuration for one selectable image model. */
export interface ImageModelOption {
  /** fal.ai endpoint identifier for the model. */
  endpointId: string
  /** Stable identifier sent to the API routes. */
  id: ImageModelId
  /** Short label rendered inside the segmented control. */
  label: string
  /** Longer label used in step group badges, tooltips, and status messages. */
  longLabel: string
  /** Optional quality tier forwarded to endpoints that accept `quality`. */
  quality?: typeof CHARACTER_SHEET_QUALITY
  /** Whether the endpoint expects `aspect_ratio` + `resolution` or explicit `image_size` pixels. */
  sizingMode: ImageModelSizingMode
  /** Whether the endpoint honors `output_format` (`jpeg` / `png`). */
  supportsOutputFormat: boolean
}

/**
 * Options for the global image-model switch. Applied to the 10 casting
 * portraits, single-portrait regeneration, 16:9 character sheets, and
 * character full-body front renders for 3D previz.
 */
export const IMAGE_MODEL_OPTIONS: readonly ImageModelOption[] = [
  {
    endpointId: "google/nano-banana-3/edit",
    id: "nano-banana-3",
    label: "Nano Banana 3",
    longLabel: "Nano Banana 3",
    sizingMode: "aspect-resolution",
    supportsOutputFormat: true,
  },
  {
    endpointId: "bytedance/seedream/v5.5/edit",
    id: "seedream",
    label: "Seedream 5.5",
    longLabel: "Seedream 5.5",
    sizingMode: "pixel-dimensions",
    supportsOutputFormat: true,
  },
  {
    endpointId: "openai/gpt-image-2.6/sunburst/edit",
    id: "sunburst",
    label: "GPT-2 Image",
    longLabel: "GPT Image 2.6 Sunburst",
    quality: CHARACTER_SHEET_QUALITY,
    sizingMode: "pixel-dimensions",
    supportsOutputFormat: false,
  },
] as const

/** Type guard for persisted or untrusted {@link ImageModelId} values. */
export function isImageModelId(value: unknown): value is ImageModelId {
  return (
    typeof value === "string" &&
    (IMAGE_MODEL_IDS as readonly string[]).includes(value)
  )
}

/** Resolves a persisted or optional image model value, falling back to {@link DEFAULT_IMAGE_MODEL}. */
export function resolveImageModelId(value: unknown): ImageModelId {
  return isImageModelId(value) ? value : DEFAULT_IMAGE_MODEL
}

/** Looks up the option for an image model id, defaulting to {@link DEFAULT_IMAGE_MODEL}. */
export function resolveImageModelOption(id?: ImageModelId): ImageModelOption {
  const resolvedId = resolveImageModelId(id)
  return (
    IMAGE_MODEL_OPTIONS.find((option) => option.id === resolvedId) ??
    IMAGE_MODEL_OPTIONS[0]
  )
}

/** How a fal.ai video endpoint accepts visual guidance. */
export type VideoModelInputMode = "image-to-video" | "reference"

/** Default video model used for Step 07 Bursts and Step 10 Epic Director. */
export const DEFAULT_VIDEO_MODEL = "seedance-2.5" as const

/** Selectable video model identifiers (Step 07 Bursts and Step 10 Epic Director). */
export const VIDEO_MODEL_IDS = [
  DEFAULT_VIDEO_MODEL,
  "happy-wan",
  "kling-4.5",
] as const

/** Video model identifier selectable from the top-bar segmented control. */
export type VideoModelId = (typeof VIDEO_MODEL_IDS)[number]

/** Display and fal.ai request configuration for one selectable video model. */
export interface VideoModelOption {
  /** Primary fal.ai endpoint identifier for the model. */
  endpointId: string
  /** Resolution used when Step 10 Epic Director renders on this model. */
  directorResolution: BurstVideoResolution
  /** Stable identifier sent to the API routes. */
  id: VideoModelId
  /** Whether the endpoint accepts multi-image references or a first frame (`start_image_url`). */
  inputMode: VideoModelInputMode
  /** Short label rendered inside the segmented control. */
  label: string
  /** Longer label used in step group badges, tooltips, and status messages. */
  longLabel: string
  /** Ordered Step 07 burst resolutions supported by this model. */
  supportedBurstResolutions: readonly BurstVideoResolution[]
  /** Whether `480p` runs in draft mode and returns a `draft_id` completable at `1080p`. */
  supportsDraftUpscale: boolean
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
    directorResolution: "480p",
    endpointId: "bytedance/seedance-2.5/us/reference-to-video",
    id: "seedance-2.5",
    inputMode: "reference",
    label: "Seedance 2.5",
    longLabel: "Seedance 2.5",
    supportedBurstResolutions: ["480p", "720p", "1080p", "4k"],
    supportsDraftUpscale: true,
    supportsVoiceReferences: true,
  },
  {
    directorResolution: "1080p",
    endpointId: "alibaba/happy-wan/reference-to-video",
    id: "happy-wan",
    inputMode: "reference",
    label: "HappyWan",
    longLabel: "HappyWan",
    supportedBurstResolutions: ["480p", "720p", "1080p"],
    supportsDraftUpscale: false,
    supportsVoiceReferences: true,
  },
  {
    directorResolution: "480p",
    endpointId: "kling/v4.5-preview/image-to-video",
    id: "kling-4.5",
    inputMode: "image-to-video",
    label: "Kling 4.5",
    longLabel: "Kling 4.5",
    supportedBurstResolutions: ["480p", "1080p"],
    supportsDraftUpscale: true,
    supportsVoiceReferences: false,
  },
] as const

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
  const resolvedId = resolveVideoModelId(id)
  return (
    VIDEO_MODEL_OPTIONS.find((option) => option.id === resolvedId) ??
    VIDEO_MODEL_OPTIONS[0]
  )
}

/**
 * Resolves a burst resolution against `videoModel`'s supported tiers, falling
 * back to `"1080p"` (the studio default supported by every video model) when
 * the requested tier is unavailable on that model (e.g. `"4k"` on HappyWan or
 * `"720p"`/`"4k"` on Kling 4.5).
 */
export function resolveBurstVideoResolutionForModel(
  resolution: unknown,
  videoModel?: VideoModelId
): BurstVideoResolution {
  const normalized = resolveBurstVideoResolution(resolution)
  const modelOption = resolveVideoModelOption(videoModel)
  return modelOption.supportedBurstResolutions.includes(normalized)
    ? normalized
    : DEFAULT_BURST_VIDEO_RESOLUTION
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

/** Default category folder used when no explicit category is supplied for a persisted upload. */
export const DEFAULT_MEDIA_CATEGORY = MEDIA_CATEGORY_VALUES.Uploads

/** Maximum number of media reference URLs accepted by a single `DELETE /api/media` call. */
export const DELETE_MEDIA_MAX_URLS = 100

/**
 * Synthetic variant specification used when Step 2 (Face Variation Casting
 * Director) is skipped. Stands in as the sole variant so the uploaded
 * selfie flows unchanged through Step 3's existing character sheet query
 * machinery, without agent-generated transformation or wardrobe notes.
 */
export const DIRECT_CAST_VARIANT: FaceVariantInputItem = {
  label: formatCharacterLabel(1),
  prompt:
    "Direct character sheet generation: casting was skipped, so the uploaded selfie is used as the sole reference portrait exactly as photographed.",
  transformation:
    "Facial structure, hairstyle, grooming, and skin exactly as photographed in the reference portrait — no transformation applied.",
  variantNumber: 1,
  wardrobe:
    "Garments, collar, and outfit exactly as photographed in the reference portrait, extended naturally to matching footwear.",
}

/** Maximum character length permitted for an additional character's display name. */
export const EXTRA_CHARACTER_LABEL_MAX_LENGTH = 40

/** Maximum character length permitted for the optional Director concept brief. */
export const DIRECTOR_BRIEF_MAX_LENGTH = 1_500

/** Chat messages the Epic Director reads on each reply. Older turns are dropped. */
export const DIRECTOR_CHAT_HISTORY_LIMIT = 30

/** Maximum character length of one director chat message. */
export const DIRECTOR_CHAT_MESSAGE_MAX_LENGTH = 4_000

/** Maximum number of takes (the original run plus chat renders) sent as chat context. */
export const DIRECTOR_CHAT_MAX_TAKES = 20

/** Tool-loop steps the Epic Director may take in one chat reply: the skill read, a proposal, a retry after a rejected proposal, and the closing words. */
export const DIRECTOR_CHAT_MAX_STEPS = 6

/** Default setpiece duration in seconds preselected in the Director step. */
export const DIRECTOR_DEFAULT_DURATION_SECONDS = 15

/** Setpiece durations (seconds) the Seedance 2.5 Epic Director supports. */
export const DIRECTOR_DURATION_OPTIONS = [15, 20, 30] as const

/** Longest setpiece duration the Director supports, and so the longest a single shot can run. */
export const DIRECTOR_MAX_DURATION_SECONDS = 30

/** Union of valid {@link DIRECTOR_DURATION_OPTIONS} values. */
export type DirectorDurationSeconds = (typeof DIRECTOR_DURATION_OPTIONS)[number]

/**
 * Maps the fal.ai endpoint that rendered a 480p draft (Burst or Director) to
 * the endpoint that completes it at 1080p.
 *
 * - Seedance 2.5 drafts must be completed through the exact region they were
 *   created in (`us/` pairs with `us/`), passing `{ draft_id, resolution }`.
 * - Kling 4.5 Preview drafts complete through `kling/v4.5-preview/draft-to-video`
 *   passing `{ draft_id }` only.
 */
export const DIRECTOR_DRAFT_COMPLETE_MODEL_IDS = {
  "bytedance/seedance-2.5/reference-to-video":
    "bytedance/seedance-2.5/draft/complete",
  "bytedance/seedance-2.5/us/reference-to-video":
    "bytedance/seedance-2.5/us/draft/complete",
  "kling/v4.5-preview/image-to-video": "kling/v4.5-preview/draft-to-video",
} as const

/** Union of draft model identifiers that {@link DIRECTOR_DRAFT_COMPLETE_MODEL_IDS} can complete. */
export type DirectorDraftModelId =
  keyof typeof DIRECTOR_DRAFT_COMPLETE_MODEL_IDS

/**
 * Whether a draft-completion endpoint expects an explicit `resolution` field
 * alongside `draft_id`. Seedance 2.5 `draft/complete` accepts `resolution`;
 * Kling 4.5 `draft-to-video` accepts only `draft_id`.
 */
export const DRAFT_COMPLETE_ACCEPTS_RESOLUTION: Readonly<
  Record<DirectorDraftModelId, boolean>
> = {
  "bytedance/seedance-2.5/reference-to-video": true,
  "bytedance/seedance-2.5/us/reference-to-video": true,
  "kling/v4.5-preview/image-to-video": false,
}

/** Maximum character length permitted for a Director variation's stage architecture. */
export const DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH = 2_500

/** Maximum character length permitted for a single Director video prompt. */
export const DIRECTOR_PROMPT_MAX_LENGTH = 12_000

/** Minimum character length required for a single Director video prompt. */
export const DIRECTOR_PROMPT_MIN_LENGTH = 40

/** Maximum polling timeout in milliseconds for completing one Director draft at 1080p. */
export const DIRECTOR_UPSCALE_POLL_TIMEOUT_MS = 600_000

/** Output resolution produced when a Director draft is completed. */
export const DIRECTOR_UPSCALE_RESOLUTION = "1080p" as const

/** Aspect ratio enforced for all Seedance 2.5 Director draft videos. */
export const DIRECTOR_VIDEO_ASPECT_RATIO = "16:9" as const

/** Maximum concurrent Seedance 2.5 draft jobs dispatched in parallel by the Director. */
export const DIRECTOR_VIDEO_CONCURRENCY = 2

/** Exact number of draft videos produced by the Epic Director: V1 continuous shot, V2 multi-shot cut. */
export const DIRECTOR_VIDEO_COUNT = 2

/**
 * Ordered fal.ai model identifiers for Director draft generation. Draft mode is
 * a Seedance 2.5 feature, so the Seedance 2.0 fallback used by bursts is excluded.
 */
export const DIRECTOR_VIDEO_MODEL_IDS = [
  "bytedance/seedance-2.5/us/reference-to-video",
  "bytedance/seedance-2.5/reference-to-video",
] as const

/** Maximum polling timeout in milliseconds for a single Director draft (up to 30s of footage). */
export const DIRECTOR_VIDEO_POLL_TIMEOUT_MS = 480_000

/** Draft output resolution produced when fal's `draft` flag is on. */
export const DIRECTOR_VIDEO_RESOLUTION = "480p" as const

/** Portrait aspect ratio used for the 10 casting portrait variants. */
export const FACE_VARIANT_ASPECT_RATIO = "3:4" as const

/** Maximum concurrent image generation calls per casting batch. */
export const FACE_VARIANT_CONCURRENCY = 10

/** Exact number of character variants produced by the Face Variation Casting Director. */
export const FACE_VARIANT_COUNT = 10

/**
 * Pixel height for a 3:4 casting portrait on pixel-dimension image models.
 * 1536×2048 is 3,145,728 pixels, inside Seedream's 921,600–4,624,220 range, with a 2048 long edge.
 */
export const FACE_VARIANT_IMAGE_HEIGHT = 2048

/**
 * Pixel width for a 3:4 casting portrait on pixel-dimension image models.
 * Paired with {@link FACE_VARIANT_IMAGE_HEIGHT}.
 */
export const FACE_VARIANT_IMAGE_WIDTH = 1536

/** Resolution tier for 3:4 casting portraits on aspect+resolution image models. */
export const FACE_VARIANT_RESOLUTION = "2K" as const

/** Minimum character length required for a single face variant prompt. */
export const FACE_VARIANT_PROMPT_MIN_LENGTH = 40

/**
 * First cast slot reserved for an additional character. Slots 1 to
 * {@link FACE_VARIANT_COUNT} belong to the main character's casting variants,
 * so extra characters never collide with them in sheet records or query keys.
 */
export const FIRST_EXTRA_CHARACTER_SLOT = FACE_VARIANT_COUNT + 1

/**
 * Canonical display name for a cast member. Variant 1 is `Character 01`.
 */
export function formatCharacterLabel(variantNumber: number): string {
  return `Character ${String(variantNumber).padStart(2, "0")}`
}

/**
 * Resolves the name a cast member goes by in prompts. Slots 1 to
 * {@link FACE_VARIANT_COUNT} are always `Character NN`. An additional
 * character uses its own name, stripped of quotes and line breaks (they are
 * embedded in quoted prompt text) and capped at
 * {@link EXTRA_CHARACTER_LABEL_MAX_LENGTH}, falling back to `Character NN`.
 */
export function resolveCharacterLabel(
  variantNumber: number,
  requestedLabel?: string
): string {
  if (variantNumber <= FACE_VARIANT_COUNT) {
    return formatCharacterLabel(variantNumber)
  }

  const cleaned = (requestedLabel ?? "")
    .replace(/["`\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, EXTRA_CHARACTER_LABEL_MAX_LENGTH)
    .trim()

  return cleaned || formatCharacterLabel(variantNumber)
}

/**
 * Number of evenly spaced candidate frames extracted from a burst clip when no
 * cuts can be detected in it.
 */
export const FRAME_CANDIDATE_COUNT = 20

/** Upper bound on candidate frames (one per detected cut) extracted from a burst clip. */
export const FRAME_CANDIDATE_MAX = 30

/** Maximum character length permitted for a frame-select caption. */
export const FRAME_CAPTION_MAX_LENGTH = 160

/** Maximum concurrent Frame Selects Editor runs dispatched from the client. */
export const FRAME_SELECTS_CONCURRENCY = 3

/**
 * Supported local filesystem subdirectories under `public/generated/`, including
 * legacy bare-name aliases accepted for backward compatibility with older threads.
 * This is the single source of truth shared by request validation (`schemas.ts`)
 * and filesystem persistence (`media-storage.ts`).
 */
export const GENERATED_MEDIA_CATEGORIES = [
  MEDIA_CATEGORY_VALUES.Uploads,
  MEDIA_CATEGORY_VALUES.Variants,
  MEDIA_CATEGORY_VALUES.Sheets,
  MEDIA_CATEGORY_VALUES.Bursts,
  MEDIA_CATEGORY_VALUES.Director,
  MEDIA_CATEGORY_VALUES.Selects,
  MEDIA_CATEGORY_VALUES.Previz,
  ...(Object.keys(
    CATEGORY_SUBDIRECTORY_MAP
  ) as (keyof typeof CATEGORY_SUBDIRECTORY_MAP)[]),
] as const

/** Union of valid {@link GENERATED_MEDIA_CATEGORIES} values. */
export type GeneratedMediaCategory = (typeof GENERATED_MEDIA_CATEGORIES)[number]

/** Supported binary file extensions for local media persistence. */
export type GeneratedMediaExtension =
  "glb" | "jpg" | "mp3" | "mp4" | "png" | "webp"

/** Minimum character length required for the agent-authored Identity Anchor. */
export const IDENTITY_ANCHOR_MIN_LENGTH = 20

/** Minimum character length required for the agent-authored Studio Light Lock. */
export const LIGHT_LOCK_MIN_LENGTH = 20

/**
 * Maximum character length permitted for a base64 `data:` URI field, derived
 * from {@link MAX_UPLOAD_BYTES} plus headroom for the `data:<mime>;base64,` prefix.
 */
export const MAX_DATA_URI_LENGTH = Math.ceil((UPLOAD_BYTE_LIMIT * 4) / 3) + 64

/** Most voice files one render accepts: fal's `audio_urls` limit for Seedance 2.5 reference-to-video. */
export const MAX_CHARACTER_VOICES = 10

/** Longest a stored character voice is kept (seconds); longer uploads are cut here. */
export const CHARACTER_VOICE_MAX_SECONDS = 30

/** Shortest accepted character voice (seconds); fal rejects audio under 1.8s. */
export const CHARACTER_VOICE_MIN_SECONDS = 2

/** Combined audio length one Seedance render accepts (seconds); fal's limit is 30.2. */
export const DIRECTOR_VOICE_BUDGET_SECONDS = 30

/** Maximum number of Step 08 stills the user may select as Director references. */
export const MAX_DIRECTOR_FRAMES = 8

/** Maximum number of additional characters a thread can hold beside the main character. */
export const MAX_EXTRA_CHARACTERS = 5

/**
 * First cast slot reserved for a user-uploaded character sheet. Slots 1 to
 * {@link FACE_VARIANT_COUNT} belong to casting variants and slots 11 to 15
 * belong to additional characters, so uploaded sheets never collide with either.
 */
export const FIRST_UPLOADED_SHEET_SLOT =
  FIRST_EXTRA_CHARACTER_SLOT + MAX_EXTRA_CHARACTERS

/** Maximum number of user-uploaded character sheets a thread can hold in Step 03 · Sheets. */
export const MAX_UPLOADED_SHEETS = 6

/**
 * Largest cast a thread can hold: the main character's variants, every
 * additional character slot, and every user-uploaded character sheet slot.
 * Declared after {@link MAX_EXTRA_CHARACTERS} and {@link MAX_UPLOADED_SHEETS}
 * because a `const` cannot be read before its declaration runs.
 */
export const MAX_CAST_SIZE =
  FACE_VARIANT_COUNT + MAX_EXTRA_CHARACTERS + MAX_UPLOADED_SHEETS

/** Maximum byte size permitted when persisting any generated image or video asset (150 MiB). */
export const MAX_PERSISTED_MEDIA_BYTES = 150 * 1024 * 1024

/** Maximum number of prop sheets a thread can hold in the `Props` canvas group. */
export const MAX_PROP_SHEETS = 6

/** Maximum number of wardrobe reference images attached to a single character. */
export const MAX_WARDROBE_IMAGES = 3

/** Maximum byte size permitted for a single user-uploaded image, pre-base64 (25 MiB). */
export const MAX_UPLOAD_BYTES = UPLOAD_BYTE_LIMIT

/** Maximum byte size permitted when downloading a generated video asset. */
export const MAX_VIDEO_DOWNLOAD_BYTES = MAX_PERSISTED_MEDIA_BYTES

/** Canonical mapping from a persisted media extension to its MIME type. */
export const MEDIA_MIME_BY_EXTENSION: Readonly<
  Record<GeneratedMediaExtension, string>
> = {
  glb: "model/gltf-binary",
  jpg: "image/jpeg",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  png: "image/png",
  webp: "image/webp",
}

/** Default filename prefix used when persisting an uploaded media file. */
export const MEDIA_PREFIX_DEFAULT = "upload"

/** Maximum character length permitted for a descriptive media filename prefix. */
export const MEDIA_PREFIX_MAX_LENGTH = 80

/** Canonical generated-media category folder names, shared by schemas, media persistence, and the pipeline tools. */
export const MediaCategory = MEDIA_CATEGORY_VALUES

/** Union of valid {@link MediaCategory} values. */
export type MediaCategoryValue =
  (typeof MediaCategory)[keyof typeof MediaCategory]

/** fal.ai image-to-3D endpoint that turns one image into a GLB mesh for the previz world. */
export const PREVIZ_MODEL_ENDPOINT = "fal-ai/hunyuan3d-v3/image-to-3d" as const

/** Target triangle count per previz mesh; low so a whole cast stays light to orbit. */
export const PREVIZ_MODEL_FACE_COUNT = 40_000

/** Maximum concurrent mesh builds a single previz run dispatches. */
export const PREVIZ_MODEL_CONCURRENCY = 3

/** Maximum polling timeout in milliseconds for one image-to-3D job. */
export const PREVIZ_MODEL_POLL_TIMEOUT_MS = 540_000

/** Most set pieces (walls, furniture, vehicles) the layout agent may place. */
export const PREVIZ_MAX_SET_PIECES = 24

/** Most extra people (not in the cast) the layout agent can place as mannequins. */
export const PREVIZ_MAX_EXTRAS = 12

/** Shapes the viewer draws for a set piece. */
export const PREVIZ_SET_KINDS = [
  "wall",
  "door",
  "window",
  "chair",
  "bench",
  "sofa",
  "table",
  "desk",
  "counter",
  "shelf",
  "bed",
  "plant",
  "lamp",
  "sign",
  "rug",
  "screen",
  "box",
  "cylinder",
] as const

/** Postures a person can be blocked in. */
export const PREVIZ_POSES = ["standing", "sitting"] as const

/** Pixel size of the blocking frame rendered for the Burst Shooting Director. */
export const PREVIZ_SNAPSHOT_WIDTH = 1280
export const PREVIZ_SNAPSHOT_HEIGHT = 720

/** Aspect ratio, resolution, and pixel size of the full-body front render a character sheet is turned into before meshing. */
export const PREVIZ_FRONT_IMAGE_ASPECT_RATIO = "1:1" as const
export const PREVIZ_FRONT_IMAGE_RESOLUTION = "1K" as const
export const PREVIZ_FRONT_IMAGE_WIDTH = 1024
export const PREVIZ_FRONT_IMAGE_HEIGHT = 1024

/** Maximum character length permitted for a prop sheet label. */
export const PROP_LABEL_MAX_LENGTH = 80

/** Maximum character length permitted for the optional scene brief. */
export const SCENE_BRIEF_MAX_LENGTH = 1_000

/** Maximum character length of one shot's action. */
export const SHOT_ACTION_MAX_LENGTH = 300

/** Maximum character length of one shot's camera and framing note. */
export const SHOT_CAMERA_MAX_LENGTH = 200

/** Maximum character length of one shot's dialogue. */
export const SHOT_DIALOGUE_MAX_LENGTH = 300

/** Shortest a single shot may run in the Director's multi-shot cut. */
export const SHOT_MIN_DURATION_SECONDS = 3

/** Most shots a shot list may hold: one per selectable still. */
export const SHOT_LIST_MAX_SHOTS = 8

/** Fewest shots the planner drafts. */
export const SHOT_LIST_MIN_SHOTS = 3

/** Maximum reference images accepted by the Seedance 2.0 fallback endpoint. */
export const SEEDANCE_2_0_MAX_REFERENCE_IMAGES = 9

/** Model identifier prefix shared by every Seedance 2.0 fallback endpoint. */
export const SEEDANCE_2_0_MODEL_ID_PREFIX = "bytedance/seedance-2.0/" as const

/** Canonical skill names discovered in `.skills/`. */
export const SkillName = {
  BurstShootingDirector: "burst-shooting-director",
  FaceVariationCastingDirector: "face-variation-casting-director",
  FrameSelectsEditor: "frame-selects-editor",
  PrevizLayoutArtist: "previz-layout-artist",
  SceneCameraAnalyst: "scene-camera-analyst",
  Shotcaller: "shotcaller-v2",
  ShotListFormat: "shot-list-format",
  ShotListPlanner: "shot-list-planner",
} as const

/** Union of valid skill name literals. */
export type SkillNameValue = (typeof SkillName)[keyof typeof SkillName]

/** Maximum character length permitted for the optional steering note. */
export const STEERING_NOTES_MAX_LENGTH = 500

/** Maximum character length permitted for an optional per-character wardrobe note. */
export const WARDROBE_NOTES_MAX_LENGTH = 300

/** Maximum character length permitted for a thread identifier. */
export const THREAD_ID_MAX_LENGTH = 120

/** Canonical agent tool names, used to avoid repeating string literals across agents and tools. */
export const ToolName = {
  GenerateBurstVideos: "generateBurstVideos",
  GenerateDirectorVideos: "generateDirectorVideos",
  GenerateFaceVariants: "generateFaceVariants",
  ProposeRevision: "proposeRevision",
  SelectBurstFrames: "selectBurstFrames",
  SubmitCameraReport: "submitCameraReport",
  SubmitPrevizLayout: "submitPrevizLayout",
  SubmitShotList: "submitShotList",
} as const

/** Union of valid {@link ToolName} values. */
export type ToolNameValue = (typeof ToolName)[keyof typeof ToolName]
