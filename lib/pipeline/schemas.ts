import { z } from "zod"

import { BURST_VIDEO_COUNT, FACE_VARIANT_COUNT } from "./constants"

/** Schema for a single burst video item produced by the Burst Shooting Director agent tool. */
export const burstVideoItemSchema = z.object({
  burstId: z
    .enum(["A", "B", "C", "D", "E", "F"])
    .describe("Burst identifier from A through F."),
  grammar: z
    .string()
    .min(1)
    .describe(
      "Camera grammar axis (Framing, Focal length, 3D Orbit, Occlusion, Camera, or Angle)."
    ),
  prompt: z
    .string()
    .min(20)
    .describe(
      "Complete 5-second Seedance 2.5 prompt with @Image 1+ references, 4 stage intervals, and Audio block."
    ),
  title: z
    .string()
    .min(1)
    .describe("Display title for the burst (e.g. 'Burst A — Framing')."),
})

/** Schema for the `generateBurstVideos` tool input called by the Burst Shooting Director agent. */
export const generateBurstVideosInputSchema = z.object({
  blockingDiagram: z
    .string()
    .default("Blocking Diagram: skipped.")
    .describe("Always 'Blocking Diagram: skipped.' when Blocking is OFF."),
  bursts: z
    .array(burstVideoItemSchema)
    .length(BURST_VIDEO_COUNT)
    .describe("Exactly 6 5-second burst video specifications (A through F)."),
  runOrder: z
    .string()
    .min(1)
    .describe(
      "Recommended priority order for running the 6 bursts (e.g. 'Run Order: Burst A -> Burst E -> ...')."
    ),
  sceneLock: z
    .string()
    .min(1)
    .describe(
      "1-line scene lock summarizing subject, action, lighting, and atmosphere."
    ),
})

/** Schema for a single face variant item passed to the `generateFaceVariants` agent tool. */
export const faceVariantItemSchema = z.object({
  label: z
    .string()
    .min(1)
    .describe("Short 2-4 word archetype label (e.g. 'The Disgraced Surgeon')."),
  prompt: z
    .string()
    .min(40)
    .describe(
      "Complete copy-ready Nano Banana Pro image generation prompt embedding the Identity Anchor verbatim."
    ),
  transformation: z
    .string()
    .min(1)
    .describe(
      "Specific hair, facial hair, grooming, age/weight shift, skin detail, and accessories."
    ),
  variantNumber: z
    .number()
    .int()
    .min(1)
    .max(FACE_VARIANT_COUNT)
    .describe("1-based variant index from 1 to 10."),
  wardrobe: z
    .string()
    .min(1)
    .describe("Period/world-consistent collar, garment, and fabric notes."),
})

/** Schema for the `generateFaceVariants` tool input called by the Face Variation Casting Director agent. */
export const generateFaceVariantsInputSchema = z.object({
  coherenceNote: z
    .string()
    .min(1)
    .describe("1-line summary of the shared world, era, and film stock look."),
  identityAnchor: z
    .string()
    .min(20)
    .describe(
      "Exact verbatim 2-3 sentence Identity Anchor embedded in all 10 prompts."
    ),
  referenceRead: z
    .string()
    .min(1)
    .describe(
      "1-line forensic summary of the uploaded selfie's skull, eyes, nose, and lighting."
    ),
  variants: z
    .array(faceVariantItemSchema)
    .length(FACE_VARIANT_COUNT)
    .describe("Exactly 10 distinct character variants."),
})

/** Schema for `POST /api/casting-variants` request body. */
export const castingVariantsRequestSchema = z.object({
  selfieDataUri: z
    .string()
    .min(5)
    .describe(
      "Base64 data URI or local /generated/ URL of the uploaded user selfie."
    ),
  steeringNotes: z
    .string()
    .max(500)
    .optional()
    .describe("Optional 1-line creative direction or world/era steering note."),
  threadId: z
    .string()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping."
    ),
})

/** Schema for `POST /api/character-sheets` request body. */
export const characterSheetRequestSchema = z.object({
  label: z.string().min(1).describe("Character archetype label."),
  threadId: z
    .string()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping."
    ),
  transformation: z
    .string()
    .min(1)
    .describe("Physical transformation notes from the selected variant."),
  variantImageUrl: z
    .string()
    .min(1)
    .describe("Public path or data URI of the selected 3:4 portrait."),
  variantNumber: z
    .number()
    .int()
    .min(1)
    .max(FACE_VARIANT_COUNT)
    .describe("1-based variant number (1 to 10)."),
  wardrobe: z
    .string()
    .min(1)
    .describe("Wardrobe and collar notes from the selected variant."),
})

/** Schema for a single character sheet reference passed to `POST /api/burst-videos`. */
export const burstCharacterSheetRefSchema = z.object({
  label: z.string().min(1),
  sheetImageUrl: z.string().min(1),
  variantNumber: z.number().int().min(1).max(FACE_VARIANT_COUNT),
})

/** Schema for `POST /api/burst-videos` request body. */
export const burstVideosRequestSchema = z.object({
  characterSheets: z
    .array(burstCharacterSheetRefSchema)
    .min(1)
    .max(FACE_VARIANT_COUNT)
    .describe("Generated 16:9 Three-Panel Body Composite character sheets."),
  sceneBrief: z
    .string()
    .max(1000)
    .optional()
    .describe("Optional scene description or dramatic action brief."),
  sceneStillDataUri: z
    .string()
    .min(5)
    .describe(
      "Base64 data URI or local /generated/ URL of the uploaded 16:9 scene visual still."
    ),
  threadId: z
    .string()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping."
    ),
})

/** Allowed media subfolder categories for generated and uploaded media. */
export const GENERATED_MEDIA_CATEGORIES = [
  "bursts",
  "sheets",
  "uploads",
  "variants",
  "01-uploads",
  "02-variants",
  "03-sheets",
  "04-bursts",
] as const

/** Schema for `POST /api/media` request body (persisting uploaded reference media to local filesystem). */
export const persistMediaRequestSchema = z.object({
  category: z
    .enum(GENERATED_MEDIA_CATEGORIES)
    .or(z.string())
    .default("01-uploads")
    .describe("Target subdirectory under public/generated/."),
  dataUri: z
    .string()
    .min(10)
    .describe("Base64 data URI or existing /generated/ path."),
  prefix: z
    .string()
    .min(1)
    .max(80)
    .default("upload")
    .describe("Descriptive filename prefix."),
  threadId: z
    .string()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping."
    ),
})

/** Schema for `DELETE /api/media` request body (cleaning up local filesystem media for a deleted thread). */
export const deleteMediaRequestSchema = z.object({
  urls: z
    .array(z.string().min(1))
    .max(100)
    .describe("Public /generated/... media paths to remove from disk."),
})

/** Schema for regenerating a single face variant portrait from its stored specification. */
export const regenerateVariantRequestSchema = z.object({
  selfieDataUri: z
    .string()
    .min(5)
    .describe(
      "Base64 data URI or local /generated/ URL of the uploaded user selfie."
    ),
  threadId: z
    .string()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping."
    ),
  variant: faceVariantItemSchema,
})

/** Schema for regenerating a single 5-second burst video clip from its stored specification. */
export const regenerateBurstVideoRequestSchema = z.object({
  burst: burstVideoItemSchema,
  characterSheets: z
    .array(burstCharacterSheetRefSchema)
    .min(1)
    .max(FACE_VARIANT_COUNT)
    .describe("Generated 16:9 Three-Panel Body Composite character sheets."),
  sceneStillDataUri: z
    .string()
    .min(5)
    .describe(
      "Base64 data URI or local /generated/ URL of the uploaded 16:9 scene visual still."
    ),
  threadId: z
    .string()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping."
    ),
})

/** Inferred TypeScript type for `generateBurstVideosInputSchema`. */
export type GenerateBurstVideosInput = z.infer<
  typeof generateBurstVideosInputSchema
>

/** Inferred TypeScript type for `generateFaceVariantsInputSchema`. */
export type GenerateFaceVariantsInput = z.infer<
  typeof generateFaceVariantsInputSchema
>
