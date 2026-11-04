import { z } from "zod"

import {
  BURST_VIDEO_COUNT,
  FACE_VARIANT_COUNT,
  FRAME_CANDIDATE_COUNT,
  MAX_FRAME_SELECTS,
  MAX_PROP_SHEETS,
} from "./constants"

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
      "Complete 5-second Seedance 2.5 prompt with @Image 1+ references (scene, character sheets, and any prop sheets), 4 stage intervals, and Audio block."
    ),
  title: z
    .string()
    .min(1)
    .describe("Display title for the burst (e.g. 'Burst A — Framing')."),
})

/** Schema for the `generateBurstVideos` tool input called by the Burst Shooting Director agent. */
export const generateBurstVideosInputSchema = z.object({
  bursts: z
    .array(burstVideoItemSchema)
    .length(BURST_VIDEO_COUNT)
    .describe("Exactly 6 5-second burst video specifications (A through F)."),
})

/** Schema for a single face variant item passed to the `generateFaceVariants` agent tool. */
export const faceVariantItemSchema = z.object({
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
  label: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Ignored. The server assigns Character 01–10 from variantNumber."
    ),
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

/** Schema for a single prop sheet reference passed to `POST /api/burst-videos`. */
export const burstPropSheetRefSchema = z.object({
  imageUrl: z.string().min(1),
  label: z.string().trim().min(1).max(80),
})

const propSheetsFieldSchema = z
  .array(burstPropSheetRefSchema)
  .max(MAX_PROP_SHEETS)
  .optional()
  .describe(
    "Optional user-uploaded prop sheets, appended after the character sheets."
  )

/** Schema for `POST /api/burst-videos` request body. */
export const burstVideosRequestSchema = z.object({
  characterSheets: z
    .array(burstCharacterSheetRefSchema)
    .min(1)
    .max(FACE_VARIANT_COUNT)
    .describe("Generated 16:9 Three-Panel Body Composite character sheets."),
  propSheets: propSheetsFieldSchema,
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
  "selects",
  "sheets",
  "uploads",
  "variants",
  "01-uploads",
  "02-variants",
  "03-sheets",
  "04-bursts",
  "05-selects",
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

/** Schema for `PATCH /api/media` request body (thread media folder rename). */
export const renameThreadMediaRequestSchema = z.object({
  fromThreadId: z
    .string()
    .min(1)
    .max(120)
    .describe("Existing thread identifier whose media folder is renamed."),
  toThreadId: z
    .string()
    .min(1)
    .max(120)
    .describe("New thread identifier (e.g. YYYY-MM-DD-HHmmss)."),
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
  propSheets: propSheetsFieldSchema,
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

/** Schema for the `selectBurstFrames` tool input called by the Frame Selects Editor agent. */
export const selectBurstFramesInputSchema = z.object({
  selects: z
    .array(
      z.object({
        caption: z
          .string()
          .min(1)
          .max(160)
          .describe(
            "Short slate line: shot size, lens/angle, subject, and why it is useful."
          ),
        frameNumber: z
          .number()
          .int()
          .min(1)
          .max(FRAME_CANDIDATE_COUNT)
          .describe("1-based candidate frame number (the NN in 'Frame NN')."),
      })
    )
    .min(1)
    .max(MAX_FRAME_SELECTS)
    .describe(
      `Between 1 and ${MAX_FRAME_SELECTS} distinct, sharp, on-model selects in chronological order.`
    ),
})

/** Schema for `POST /api/burst-frames` request body. */
export const burstFramesRequestSchema = z.object({
  burst: burstVideoItemSchema.extend({
    prompt: z
      .string()
      .max(8000)
      .describe("Burst prompt, passed to the editor as context only."),
  }),
  characterSheets: z
    .array(burstCharacterSheetRefSchema)
    .max(FACE_VARIANT_COUNT)
    .default([])
    .describe("Character sheets used to judge whether frames are on-model."),
  threadId: z
    .string()
    .min(1)
    .max(120)
    .optional()
    .describe(
      "Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping."
    ),
  videoUrl: z
    .string()
    .min(1)
    .describe("Local /generated/ path or remote URL of the burst MP4."),
})

/** Inferred TypeScript type for `selectBurstFramesInputSchema`. */
export type SelectBurstFramesInput = z.infer<
  typeof selectBurstFramesInputSchema
>

/** Inferred TypeScript type for `generateBurstVideosInputSchema`. */
export type GenerateBurstVideosInput = z.infer<
  typeof generateBurstVideosInputSchema
>

/** Inferred TypeScript type for `generateFaceVariantsInputSchema`. */
export type GenerateFaceVariantsInput = z.infer<
  typeof generateFaceVariantsInputSchema
>
