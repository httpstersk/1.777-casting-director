/** Maximum number of tool-loop steps permitted per agent invocation. */
export const AGENT_MAX_STEPS = 10

/** OpenAI model identifier used for the Casting Director and Burst Shooting Director agents. */
export const AGENT_MODEL_ID = "gpt-5.4-mini" as const

/** Canonical metadata for the six 5-second Seedance 2.5 Draft bursts. */
export const BURST_DEFINITIONS = [
  {
    burstId: "A",
    grammar: "Framing",
    subtitle: "Re-stage across scale (WS -> MS -> MCU -> ECU)",
    title: "Burst A — Framing",
  },
  {
    burstId: "B",
    grammar: "Focal length",
    subtitle: "Re-lens across FOV (24mm -> 50mm -> 100mm -> 50mm)",
    title: "Burst B — Focal length",
  },
  {
    burstId: "C",
    grammar: "3D Orbit",
    subtitle: "Sweep azimuth around subject across 4 compass points",
    title: "Burst C — 3D Orbit",
  },
  {
    burstId: "D",
    grammar: "Occlusion",
    subtitle: "Reveal from behind foreground mass into clean hero hold",
    title: "Burst D — Occlusion",
  },
  {
    burstId: "E",
    grammar: "Camera",
    subtitle: "Continuous uncut physical rig trajectory across 4 beats",
    title: "Burst E — Camera",
  },
  {
    burstId: "F",
    grammar: "Angle",
    subtitle: "Re-pitch elevation across low, eye, high, and overhead",
    title: "Burst F — Angle",
  },
] as const

/** Aspect ratio enforced for all Seedance 2.5 Draft burst videos. */
export const BURST_VIDEO_ASPECT_RATIO = "16:9" as const

/** Maximum concurrent Seedance 2.5 video jobs dispatched in parallel. */
export const BURST_VIDEO_CONCURRENCY = 3

/** Exact number of 5-second burst videos produced by the Burst Shooting Director. */
export const BURST_VIDEO_COUNT = 6

/** Fixed clip duration in seconds for every Seedance 2.5 burst video. */
export const BURST_VIDEO_DURATION_SECONDS = 5

/** Ordered fal.ai video model identifiers to try for Seedance 2.5 Draft generation. */
export const BURST_VIDEO_FALLBACK_MODEL_IDS = [
  "bytedance/seedance-2.5/us/reference-to-video",
  "bytedance/seedance-2.5/reference-to-video",
  "bytedance/seedance-2.0/fast/reference-to-video",
] as const

/** Primary fal.ai model identifier for Seedance 2.5 Draft reference-to-video generation. */
export const BURST_VIDEO_MODEL_ID =
  "bytedance/seedance-2.5/us/reference-to-video" as const

/** Polling interval in milliseconds while awaiting fal.ai video queue completion. */
export const BURST_VIDEO_POLL_INTERVAL_MS = 5_000

/** Maximum polling timeout in milliseconds for a single Seedance 2.5 burst video. */
export const BURST_VIDEO_POLL_TIMEOUT_MS = 300_000

/** Draft output resolution passed to Seedance 2.5 for rapid multi-camera coverage. */
export const BURST_VIDEO_RESOLUTION = "480p" as const

/** Aspect ratio for the Three-Panel Body Composite character sheets. */
export const CHARACTER_SHEET_ASPECT_RATIO = "16:9" as const

/** Pixel height for the 16:9 Three-Panel Body Composite rendered on GPT Image 2.5 Sunburst. */
export const CHARACTER_SHEET_HEIGHT = 1152

/** fal.ai model identifier for GPT Image 2.5 Sunburst image editing. */
export const CHARACTER_SHEET_MODEL_ID =
  "openai/gpt-image-2.5/sunburst/edit" as const

/** Quality tier passed to GPT Image 2.5 Sunburst. */
export const CHARACTER_SHEET_QUALITY = "high" as const

/** Pixel width for the 16:9 Three-Panel Body Composite rendered on GPT Image 2.5 Sunburst. */
export const CHARACTER_SHEET_WIDTH = 2048

/** Portrait aspect ratio used for the 10 Nano Banana Pro casting variants. */
export const FACE_VARIANT_ASPECT_RATIO = "3:4" as const

/** Maximum concurrent Nano Banana Pro image generation calls per batch. */
export const FACE_VARIANT_CONCURRENCY = 5

/** Exact number of character variants produced by the Face Variation Casting Director. */
export const FACE_VARIANT_COUNT = 10

/** fal.ai model identifier for Nano Banana Pro reference-guided portrait editing. */
export const FACE_VARIANT_MODEL_ID = "fal-ai/nano-banana-pro/edit" as const

/** Resolution tier passed to Nano Banana Pro. */
export const FACE_VARIANT_RESOLUTION = "2K" as const

/** Maximum byte size permitted when downloading a generated video asset (150 MiB). */
export const MAX_VIDEO_DOWNLOAD_BYTES = 150 * 1024 * 1024

/** Canonical skill names discovered in `.skills/`. */
export const SkillName = {
  BurstShootingDirector: "burst-shooting-director",
  FaceVariationCastingDirector: "face-variation-casting-director",
} as const

/** Union of valid skill name literals. */
export type SkillNameValue = (typeof SkillName)[keyof typeof SkillName]
