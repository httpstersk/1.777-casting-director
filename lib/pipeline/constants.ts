import { MEDIA_PROVIDER_IDS, MEDIA_PROVIDERS } from "./providers/provider-ids"
import type { BurstId, FaceVariantInputItem } from "./types"
import type { VideoModelId } from "./video-models"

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
  VideoSheets: "08-video-sheets",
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
export const ALLOWED_REMOTE_MEDIA_HOST_SUFFIXES: readonly string[] =
  MEDIA_PROVIDER_IDS.flatMap((id) => MEDIA_PROVIDERS[id].mediaHosts)

/** Default clip duration in seconds for the six frozen-instant camera grammar bursts (`A`–`F`). */
export const BURST_VIDEO_DURATION_SECONDS = 5

/** Burst identifier for the 30-second visual Scene Digest method (60 explicit 0.5s hard cuts). */
export const SCENE_DIGEST_BURST_ID = "G" as const

/** Clip duration in seconds for the Scene Digest burst method (`G`). */
export const SCENE_DIGEST_BURST_DURATION_SECONDS = 30

/** Target duration in seconds per explicit hard-cut shot in Burst G (`30s / 0.5s = 60` shots). */
export const SCENE_DIGEST_SHOT_DURATION_SECONDS = 0.5

/** Exact number of timecoded 0.5-second hard-cut shots planned for Burst G (30s Scene Digest). */
export const SCENE_DIGEST_SHOT_COUNT =
  SCENE_DIGEST_BURST_DURATION_SECONDS / SCENE_DIGEST_SHOT_DURATION_SECONDS

/** Maximum character length permitted for a single Burst G shot's camera specification. */
export const SCENE_DIGEST_SHOT_CAMERA_MAX_LENGTH = 85

/** Maximum character length permitted for a single Burst G shot's concrete visual beat. */
export const SCENE_DIGEST_SHOT_VISUAL_MAX_LENGTH = 150

/** Canonical metadata for all burst methods (`A`–`F` are 5-second camera grammars; `G` is the 30-second Scene Digest). */
export const BURST_DEFINITIONS = [
  {
    burstId: "A",
    durationSeconds: BURST_VIDEO_DURATION_SECONDS,
    grammar: "3D Orbit",
    subtitle: "Locked-off positions on a 3D sphere",
    title: "3D Orbit",
  },
  {
    burstId: "B",
    durationSeconds: BURST_VIDEO_DURATION_SECONDS,
    grammar: "Camera",
    subtitle: "Super 8, 16mm, 35mm, IMAX & digital",
    title: "Camera",
  },
  {
    burstId: "C",
    durationSeconds: BURST_VIDEO_DURATION_SECONDS,
    grammar: "Angle",
    subtitle: "Low, eye-level, and overhead",
    title: "Elevation",
  },
  {
    burstId: "D",
    durationSeconds: BURST_VIDEO_DURATION_SECONDS,
    grammar: "Focal length",
    subtitle: "24mm to 135mm optical punch",
    title: "Focal Length",
  },
  {
    burstId: "E",
    durationSeconds: BURST_VIDEO_DURATION_SECONDS,
    grammar: "Framing",
    subtitle: "Wide to extreme close-up",
    title: "Framing",
  },
  {
    burstId: "F",
    durationSeconds: BURST_VIDEO_DURATION_SECONDS,
    grammar: "Occlusion",
    subtitle: "Foreground reveal into hold",
    title: "Occlusion",
  },
  {
    burstId: SCENE_DIGEST_BURST_ID,
    durationSeconds: SCENE_DIGEST_BURST_DURATION_SECONDS,
    grammar: "Scene Digest",
    subtitle: "30s storyline digest · 60 timed cuts",
    title: "Scene Digest",
  },
] as const satisfies ReadonlyArray<{
  burstId: BurstId
  durationSeconds: number
  grammar: string
  subtitle: string
  title: string
}>

/** Ordered burst identifiers derived from {@link BURST_DEFINITIONS}, used for schema validation. */
export const BURST_IDS = BURST_DEFINITIONS.map((burst) => burst.burstId) as [
  BurstId,
  ...BurstId[],
]

/** Burst methods `A`–`F`: 5-second frozen-instant camera grammars. */
export const CAMERA_BURST_DEFINITIONS = BURST_DEFINITIONS.filter(
  (def) => def.burstId !== SCENE_DIGEST_BURST_ID
)

/** The Scene Digest burst definition (`G`). */
export const SCENE_DIGEST_BURST_DEFINITION = BURST_DEFINITIONS.find(
  (def) => def.burstId === SCENE_DIGEST_BURST_ID
)!

/** Short facts line for the Scene Digest, shared by the Scene and Bursts steps. */
export const SCENE_DIGEST_META_LABEL = `${SCENE_DIGEST_BURST_DURATION_SECONDS}s · ${SCENE_DIGEST_SHOT_COUNT} cuts`

/** Short facts line for the camera bursts, shared by the Scene and Bursts steps. */
export const CAMERA_BURSTS_META_LABEL = `${BURST_VIDEO_DURATION_SECONDS}s each`

/** Returns `true` when `burstId` is the 30-second Scene Digest method (`G`). */
export function isSceneDigestBurst(burstId: BurstId): boolean {
  return burstId === SCENE_DIGEST_BURST_ID
}

/** Returns the target clip duration in seconds for a burst method (`5` for `A`–`F`, `30` for `G`). */
export function getBurstDurationSeconds(burstId: BurstId): number {
  return (
    BURST_DEFINITIONS.find((def) => def.burstId === burstId)?.durationSeconds ??
    BURST_VIDEO_DURATION_SECONDS
  )
}

/** Burst methods enabled by default for new threads (only Framing is active). */
export const DEFAULT_ENABLED_BURST_IDS: readonly BurstId[] = ["E"]

/** Deduplicates and orders burst IDs in canonical `A`–`G` order (may be empty). */
export function sortBurstIds(ids: readonly BurstId[]): BurstId[] {
  const allowed = new Set<string>(ids)
  return BURST_IDS.filter((burstId) => allowed.has(burstId))
}

/** Deduplicates and orders burst IDs in canonical `A`–`G` order, falling back to {@link DEFAULT_ENABLED_BURST_IDS} when empty. */
export function normalizeBurstIds(ids?: readonly BurstId[]): BurstId[] {
  const sorted = ids ? sortBurstIds(ids) : []
  return sorted.length > 0 ? sorted : [...DEFAULT_ENABLED_BURST_IDS]
}

/** Maximum character length permitted for a burst prompt passed as read-only editor context. */
export const BURST_PROMPT_CONTEXT_MAX_LENGTH = 18_000

/** Maximum character length permitted for a single burst video prompt. */
export const BURST_PROMPT_MAX_LENGTH = 18_000

/** Minimum character length required for a single burst video prompt. */
export const BURST_PROMPT_MIN_LENGTH = 20

/** Aspect ratio enforced for all burst videos. */
export const BURST_VIDEO_ASPECT_RATIO = "16:9" as const

/** Maximum concurrent burst video jobs dispatched in parallel. */
export const BURST_VIDEO_CONCURRENCY = 3

/** Total number of available burst methods in {@link BURST_DEFINITIONS}. */
export const BURST_VIDEO_COUNT = BURST_DEFINITIONS.length

/** Ordered fal.ai video model identifiers to try for Seedance 2.6 burst generation. */
export const BURST_VIDEO_FALLBACK_MODEL_IDS = [
  "bytedance/seedance-2.6/reference-to-video",
  "bytedance/seedance-2.5/us/reference-to-video",
  "bytedance/seedance-2.0/fast/reference-to-video",
] as const

/** Polling interval in milliseconds while awaiting fal.ai video queue completion. */
export const BURST_VIDEO_POLL_INTERVAL_MS = 5_000

/** Maximum polling timeout in milliseconds for a single 5-second burst video. */
export const BURST_VIDEO_POLL_TIMEOUT_MS = 300_000

/** Maximum polling timeout in milliseconds for a single 30-second Scene Digest burst video. */
export const SCENE_DIGEST_BURST_POLL_TIMEOUT_MS = 480_000

/** Output resolution produced when a 480p burst draft is completed. */
export const BURST_UPSCALE_RESOLUTION = "1080p" as const

export {
  BURST_VIDEO_RESOLUTION_OPTIONS,
  BURST_VIDEO_RESOLUTIONS,
  type BurstVideoResolution,
  type BurstVideoResolutionOption,
  DEFAULT_BURST_VIDEO_RESOLUTION,
  formatBurstVideoResolution,
  isBurstVideoDraftResolution,
  isBurstVideoResolution,
  resolveBurstVideoResolution,
} from "./video-models"

/** Maximum character length permitted for the Camera Report look line (optical effects + 4-part scene color palette) sent to the Epic Director. */
export const CAMERA_LOOK_LINE_MAX_LENGTH = 1_200

/** Default vividness / avant-gardeness tier for Step 02 Face Variation Casting. */
export const DEFAULT_CASTING_VIVIDNESS = "medium" as const

/** Ordered vividness / avant-gardeness tiers selectable in Step 01 · Reference. */
export const CASTING_VIVIDNESS_LEVELS = [
  "low",
  DEFAULT_CASTING_VIVIDNESS,
  "high",
] as const

/** Vividness / avant-gardeness tier governing casting facial features, styling, and wardrobe. */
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
 * Ordered from grounded everyday casting (`low`) to heightened avant-garde
 * facial reshaping and sculptural wardrobe (`high`).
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
  videoSheets: MEDIA_CATEGORY_VALUES.VideoSheets,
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
  /** Maximum number of input images accepted in `image_urls` by this endpoint. */
  maxReferenceImages: number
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
    maxReferenceImages: 14,
    sizingMode: "aspect-resolution",
    supportsOutputFormat: true,
  },
  {
    endpointId: "bytedance/seedream/v5.5/edit",
    id: "seedream",
    label: "Seedream 5.5",
    longLabel: "Seedream 5.5",
    maxReferenceImages: 10,
    sizingMode: "pixel-dimensions",
    supportsOutputFormat: true,
  },
  {
    endpointId: "openai/gpt-image-2.6/sunburst/edit",
    id: "sunburst",
    label: "GPT-2 Image",
    longLabel: "GPT Image 2.6 Sunburst",
    maxReferenceImages: 16,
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

export {
  buildFalVideoProviderOptions,
  type BuildFalVideoProviderOptionsInput,
  capReferenceImagesForVideoModel,
  DEFAULT_VIDEO_MODEL,
  type FalVideoProviderOptions,
  formatBurstVideoResolutionForModel,
  getBurstVideoResolutionOptionsForModel,
  isBurstVideoDraftResolutionForModel,
  isVideoModelId,
  resolveBurstVideoResolutionForModel,
  resolveVideoModelId,
  resolveVideoModelOption,
  VIDEO_MODEL_IDS,
  VIDEO_MODEL_OPTIONS,
  VIDEO_MODEL_PARTNER_QUEUE_PREFIXES,
  type VideoModelFalSchema,
  type VideoModelId,
  type VideoModelInputMode,
  type VideoModelOption,
  type VideoModelPromptSyntax,
} from "./video-models"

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

/** Setpiece durations (seconds) the Epic Director supports. */
export const DIRECTOR_DURATION_OPTIONS = [15, 20, 30] as const

/** Longest setpiece duration the Director supports, and so the longest a single shot can run. */
export const DIRECTOR_MAX_DURATION_SECONDS = 30

/** Union of valid {@link DIRECTOR_DURATION_OPTIONS} values. */
export type DirectorDurationSeconds = (typeof DIRECTOR_DURATION_OPTIONS)[number]

/**
 * Maps the fal.ai endpoint that rendered a 480p draft (Burst or Director) to
 * the endpoint that completes it at 1080p.
 *
 * - Legacy Seedance 2.5 drafts must be completed through the exact region they
 *   were created in (`us/` pairs with `us/`), passing `{ draft_id, resolution }`.
 *   (Seedance 2.6 renders directly at `720p`/`1080p`/`4k` without draft mode.)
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

/** Aspect ratio enforced for all Director videos. */
export const DIRECTOR_VIDEO_ASPECT_RATIO = "16:9" as const

/** Maximum concurrent Director video jobs dispatched in parallel. */
export const DIRECTOR_VIDEO_CONCURRENCY = 2

/** Exact number of videos produced by the Epic Director: V1 continuous shot, V2 multi-shot cut. */
export const DIRECTOR_VIDEO_COUNT = 2

/**
 * Ordered fal.ai model identifiers for Seedance 2.6 Director and Video Sheet
 * generation (with Seedance 2.5 US as a 404 fallback; Seedance 2.0 is excluded
 * because it caps at 9 images and 720p).
 */
export const DIRECTOR_VIDEO_MODEL_IDS = [
  "bytedance/seedance-2.6/reference-to-video",
  "bytedance/seedance-2.5/us/reference-to-video",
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
 * Number of evenly spaced candidate frames extracted from a 5-second burst clip
 * when no cuts can be detected in it (1 every 0.2s).
 */
export const FRAME_CANDIDATE_COUNT = 25

/** Upper bound on candidate frames (one per detected cut) extracted from a 5-second burst clip. */
export const FRAME_CANDIDATE_MAX = 35

/**
 * Number of evenly spaced candidate frames extracted from a 30-second Scene
 * Digest burst clip when fewer than two cuts can be detected (1 every 0.5s).
 */
export const SCENE_DIGEST_FRAME_FALLBACK_COUNT = SCENE_DIGEST_SHOT_COUNT

/** Upper bound on candidate frames (one per detected cut) extracted from a 30-second Scene Digest clip. */
export const SCENE_DIGEST_FRAME_CANDIDATE_MAX = 80

/** Maximum number of candidate frames reviewed in a single Frame Selects Editor vision call. */
export const FRAME_SELECTS_BATCH_SIZE = 25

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
  MEDIA_CATEGORY_VALUES.VideoSheets,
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

/** Most voice files one render accepts: fal's `audio_urls` limit for Seedance 2.6 reference-to-video. */
export const MAX_CHARACTER_VOICES = 10

/** Longest a stored character voice is kept (seconds); longer uploads are cut here. */
export const CHARACTER_VOICE_MAX_SECONDS = 30

/** Shortest accepted character voice (seconds); fal rejects audio under 1.8s. */
export const CHARACTER_VOICE_MIN_SECONDS = 2

/** Combined audio length one Seedance render accepts (seconds); fal's limit is 30.2. */
export const DIRECTOR_VOICE_BUDGET_SECONDS = 30

/** Combined reference video length one Seedance 2.6 render accepts (seconds); fal's limit is 30.2. */
export const DIRECTOR_VIDEO_BUDGET_SECONDS = 30

/** fal.ai Seed Audio 1.5 endpoint used to synthesize designed character voice auditions. */
export const SEED_AUDIO_ENDPOINT =
  "bytedance/seed-audio-1.5/text-to-audio" as const

/** Polling interval in milliseconds while awaiting Seed Audio 1.5 queue completion. */
export const SEED_AUDIO_POLL_INTERVAL_MS = 2_000

/** Maximum polling timeout in milliseconds for one Seed Audio 1.5 synthesis job. */
export const SEED_AUDIO_POLL_TIMEOUT_MS = 180_000

/** fal.ai VEED Clean Audio endpoint used to denoise and restore uploaded character voices. */
export const VEED_CLEAN_AUDIO_ENDPOINT = "veed/clean-audio" as const

/** Suppression strength passed to VEED Clean Audio (`0.874` = validated `-18 dB` floor). */
export const VEED_CLEAN_AUDIO_STRENGTH = 0.874

/** Polling interval in milliseconds while awaiting VEED Clean Audio queue completion. */
export const VEED_CLEAN_AUDIO_POLL_INTERVAL_MS = 1_500

/** Maximum polling timeout in milliseconds for one VEED Clean Audio job. */
export const VEED_CLEAN_AUDIO_POLL_TIMEOUT_MS = 120_000

/** Ordered option identifiers for Voice Design auditions (`A`, `B`, `C`). */
export const VOICE_OPTION_IDS = ["A", "B", "C"] as const

/** Exact number of contrasting voice options designed per audition pass. */
export const VOICE_OPTIONS_COUNT = VOICE_OPTION_IDS.length

/** Maximum concurrent Seed Audio 1.5 synthesis jobs per audition pass. */
export const VOICE_OPTIONS_CONCURRENCY = 3

/** Maximum character length for a Seed Audio 1.5 prompt authored by the Voice Designer. */
export const VOICE_PROMPT_MAX_LENGTH = 2_000

/** Maximum character length for optional user voice/signature-move performance notes. */
export const PERFORMANCE_NOTES_MAX_LENGTH = 400

/** Maximum character length for an optional per-character voice accent override. */
export const VOICE_ACCENT_MAX_LENGTH = 80

/** Curated voice accent presets offered in Step 05 · Video Sheets (users may also enter any custom accent). */
export const VOICE_ACCENT_PRESETS = [
  "American (General)",
  "Southern US",
  "New York",
  "British (RP)",
  "London",
  "Scottish",
  "Irish",
  "Australian",
  "French",
  "Italian",
  "Spanish",
  "German",
  "Eastern European",
  "Japanese",
  "Indian",
  "West African",
] as const

/** Aspect ratio enforced for all Character Video Sheets. */
export const VIDEO_SHEET_ASPECT_RATIO = "16:9" as const

/** Default output resolution for Step 04 · Video Sheets. */
export const DEFAULT_VIDEO_SHEET_RESOLUTION = "720p" as const

/** Default duration in seconds for a split-screen Character Video Sheet (left: talking close-up, right: simultaneous silent full-body turnaround). */
export const VIDEO_SHEET_DURATION_SECONDS = 10

/** Maximum polling timeout in milliseconds for rendering one Character Video Sheet. */
export const VIDEO_SHEET_POLL_TIMEOUT_MS = 360_000

/** Maximum character length permitted for a single Character Video Sheet prompt. */
export const VIDEO_SHEET_PROMPT_MAX_LENGTH = 6_000

/** Minimum character length required for a single Character Video Sheet prompt. */
export const VIDEO_SHEET_PROMPT_MIN_LENGTH = 40

/** Output resolution produced when a 480p Character Video Sheet draft is completed. */
export const VIDEO_SHEET_UPSCALE_RESOLUTION = "1080p" as const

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

/** Maximum number of reference portraits of the same subject in Step 01 · Reference. */
export const MAX_REFERENCE_IMAGES = 5

/** Maximum number of scene images (1 location still or 2–6 mood board refs) in Step 06 · Scene. */
export const MAX_SCENE_IMAGES = 6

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

/** Maximum character length permitted for the optional scene brief / full verbatim screenplay scene. */
export const SCENE_BRIEF_MAX_LENGTH = 8_000

/** Maximum character length permitted for optional Director Notes (look note) in Burst G Scene Digest. */
export const SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH = 600

/** Maximum number of role-aware reference image bindings (`@Image1..@Image8`) in Burst G Scene Digest. */
export const SCENE_DIGEST_MAX_REFERENCE_IMAGES = 8

/** Maximum character length permitted for the AI-synthesized or user-edited mood board style blend. */
export const SCENE_STYLE_BLEND_MAX_LENGTH = 1_500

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

/** Columns in the canvas Storyboard grid (4-up, holding up to 8 shots in 2 rows). */
export const SHOT_LIST_GRID_COLS = 4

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
  SceneDirectorMuse: "scene-director-muse",
  SceneDirectorSeedance: "scene-director-seedance",
  SceneMoodBoardAnalyst: "scene-mood-board-analyst",
  ShotListFormat: "shot-list-format",
  ShotListPlanner: "shot-list-planner",
  VideoSheetDirector: "video-sheet-director",
  VoiceDesign: "voice-design",
} as const

/** Union of valid skill name literals. */
export type SkillNameValue = (typeof SkillName)[keyof typeof SkillName]

/** Selectable Epic Director prompting techniques (explicit skill overrides). */
export const DIRECTOR_TECHNIQUE_IDS = [
  SkillName.SceneDirectorSeedance,
  SkillName.SceneDirectorMuse,
] as const

/** Concrete Epic Director prompting technique identifier. */
export type DirectorTechniqueId = (typeof DIRECTOR_TECHNIQUE_IDS)[number]

/** Default UI selection for the Director technique switcher (`"auto"` follows the active video model). */
export const DEFAULT_DIRECTOR_TECHNIQUE = "auto" as const

/** Stored/UI selection for the Epic Director technique switcher. */
export type DirectorTechniqueSelection =
  | typeof DEFAULT_DIRECTOR_TECHNIQUE
  | DirectorTechniqueId

/** Display metadata for one selectable Epic Director prompting technique. */
export interface DirectorTechniqueOption {
  /** Concrete skill identifier (`scene-director-seedance` or `scene-director-muse`). */
  id: DirectorTechniqueId
  /** Short pill label rendered in the Step 11 technique segmented control. */
  label: string
  /** Short format tag shown in tooltips (e.g. `"16-slot spine"`). */
  shortDescription: string
}

/** Ordered metadata for the two Epic Director prompting techniques. */
export const DIRECTOR_TECHNIQUE_OPTIONS: readonly DirectorTechniqueOption[] = [
  {
    id: SkillName.SceneDirectorSeedance,
    label: "Seedance",
    shortDescription: "16-slot spine",
  },
  {
    id: SkillName.SceneDirectorMuse,
    label: "Muse",
    shortDescription: "8-section structure",
  },
] as const

/** Type guard for persisted or untrusted {@link DirectorTechniqueId} values. */
export function isDirectorTechniqueId(
  value: unknown
): value is DirectorTechniqueId {
  return (
    typeof value === "string" &&
    (DIRECTOR_TECHNIQUE_IDS as readonly string[]).includes(value)
  )
}

/** Type guard for persisted or untrusted {@link DirectorTechniqueSelection} values. */
export function isDirectorTechniqueSelection(
  value: unknown
): value is DirectorTechniqueSelection {
  return value === DEFAULT_DIRECTOR_TECHNIQUE || isDirectorTechniqueId(value)
}

/** Resolves a persisted or optional technique selection, falling back to `"auto"`. */
export function resolveDirectorTechniqueSelection(
  value: unknown
): DirectorTechniqueSelection {
  return isDirectorTechniqueSelection(value)
    ? value
    : DEFAULT_DIRECTOR_TECHNIQUE
}

/**
 * Resolves the concrete Director prompting technique (`scene-director-seedance`
 * or `scene-director-muse`) from an optional UI selection and the active video
 * model. Explicit overrides win; `"auto"` / omitted selects Muse for Muse Video
 * 2 and Seedance for all other models.
 */
export function resolveDirectorTechnique(
  videoModel?: VideoModelId,
  selection?: DirectorTechniqueSelection
): DirectorTechniqueId {
  if (selection && selection !== DEFAULT_DIRECTOR_TECHNIQUE) {
    return selection
  }
  return videoModel === "muse-video-2"
    ? SkillName.SceneDirectorMuse
    : SkillName.SceneDirectorSeedance
}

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
  GenerateVideoSheet: "generateVideoSheet",
  GenerateVoiceOptions: "generateVoiceOptions",
  ProposeRevision: "proposeRevision",
  SelectBurstFrames: "selectBurstFrames",
  SubmitCameraReport: "submitCameraReport",
  SubmitMoodBoardReport: "submitMoodBoardReport",
  SubmitPrevizLayout: "submitPrevizLayout",
  SubmitSceneDigestShots: "submitSceneDigestShots",
  SubmitShotList: "submitShotList",
} as const

/** Union of valid {@link ToolName} values. */
export type ToolNameValue = (typeof ToolName)[keyof typeof ToolName]
