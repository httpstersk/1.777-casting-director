import { z } from "zod"

import {
  BURST_IDS,
  BURST_PROMPT_CONTEXT_MAX_LENGTH,
  BURST_PROMPT_MAX_LENGTH,
  BURST_PROMPT_MIN_LENGTH,
  BURST_VIDEO_COUNT,
  DEFAULT_MEDIA_CATEGORY,
  DELETE_MEDIA_MAX_URLS,
  DIRECTOR_BRIEF_MAX_LENGTH,
  DIRECTOR_DRAFT_COMPLETE_MODEL_IDS,
  DIRECTOR_DURATION_OPTIONS,
  DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH,
  DIRECTOR_PROMPT_MAX_LENGTH,
  DIRECTOR_PROMPT_MIN_LENGTH,
  DIRECTOR_STORY_IDEA_COUNT,
  DIRECTOR_STORY_IDEA_GENRES,
  DIRECTOR_VIDEO_COUNT,
  type DirectorDraftModelId,
  EXTRA_CHARACTER_LABEL_MAX_LENGTH,
  FACE_VARIANT_COUNT,
  FACE_VARIANT_PROMPT_MIN_LENGTH,
  FRAME_CANDIDATE_COUNT,
  FRAME_CAPTION_MAX_LENGTH,
  GENERATED_MEDIA_CATEGORIES,
  IDENTITY_ANCHOR_MIN_LENGTH,
  MAX_CAST_SIZE,
  MAX_DATA_URI_LENGTH,
  MAX_DIRECTOR_FRAMES,
  MAX_FRAME_SELECTS,
  MAX_PROP_SHEETS,
  MEDIA_PREFIX_DEFAULT,
  MEDIA_PREFIX_MAX_LENGTH,
  PROP_LABEL_MAX_LENGTH,
  SCENE_BRIEF_MAX_LENGTH,
  STEERING_NOTES_MAX_LENGTH,
  THREAD_ID_MAX_LENGTH,
} from "./constants"

/** A base64 `data:` image/video URI, or an existing local `/generated/...` path. */
const mediaRefFieldSchema = z
  .string()
  .min(5)
  .max(MAX_DATA_URI_LENGTH)
  .describe("Base64 data URI or local /generated/ URL of the media reference.")

/** Optional thread identifier shared by every request scoped to a casting thread. */
const threadIdFieldSchema = z
  .string()
  .min(1)
  .max(THREAD_ID_MAX_LENGTH)
  .optional()
  .describe(
    "Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping."
  )

/** Schema for a single character sheet reference passed to `POST /api/burst-videos`. */
export const burstCharacterSheetRefSchema = z.object({
  label: z.string().min(1).max(EXTRA_CHARACTER_LABEL_MAX_LENGTH),
  sheetImageUrl: z.string().min(1).max(MAX_DATA_URI_LENGTH),
  variantNumber: z.number().int().min(1).max(MAX_CAST_SIZE),
})

/** Reusable schema for the generated character sheets attached to a burst request. */
const characterSheetsFieldSchema = z
  .array(burstCharacterSheetRefSchema)
  .min(1)
  .max(MAX_CAST_SIZE)
  .describe("Generated 16:9 Three-Panel Body Composite character sheets.")

/** Schema for a single prop sheet reference passed to `POST /api/burst-videos`. */
export const burstPropSheetRefSchema = z.object({
  imageUrl: z.string().min(1).max(MAX_DATA_URI_LENGTH),
  label: z.string().trim().min(1).max(PROP_LABEL_MAX_LENGTH),
})

/** Reusable schema for the optional prop sheets attached to a burst request. */
const propSheetsFieldSchema = z
  .array(burstPropSheetRefSchema)
  .max(MAX_PROP_SHEETS)
  .optional()
  .describe(
    "Optional user-uploaded prop sheets, appended after the character sheets."
  )

/** Schema for a single burst video item produced by the Burst Shooting Director agent tool. */
export const burstVideoItemSchema = z.object({
  burstId: z.enum(BURST_IDS).describe("Burst identifier from A through F."),
  grammar: z
    .string()
    .min(1)
    .describe(
      "Camera grammar axis (Framing, Focal length, 3D Orbit, Occlusion, Camera, or Angle)."
    ),
  prompt: z
    .string()
    .min(BURST_PROMPT_MIN_LENGTH)
    .max(BURST_PROMPT_MAX_LENGTH)
    .describe(
      "Complete 5-second Seedance 2.5 prompt with @Image 1+ references (scene, character sheets, and any prop sheets), 4 stage intervals, and Audio block."
    ),
  title: z
    .string()
    .min(1)
    .describe("Display title for the burst (e.g. 'Burst A — Framing')."),
})

/** Schema for `POST /api/burst-frames` request body. */
export const burstFramesRequestSchema = z.object({
  burst: burstVideoItemSchema.extend({
    prompt: z
      .string()
      .max(BURST_PROMPT_CONTEXT_MAX_LENGTH)
      .describe("Burst prompt, passed to the editor as context only."),
  }),
  characterSheets: z
    .array(burstCharacterSheetRefSchema)
    .max(MAX_CAST_SIZE)
    .default([])
    .describe("Character sheets used to judge whether frames are on-model."),
  threadId: threadIdFieldSchema,
  videoUrl: z
    .string()
    .min(1)
    .max(MAX_DATA_URI_LENGTH)
    .describe(
      "Local /generated/ path or allowlisted remote URL of the burst MP4."
    ),
})

/** Schema for `POST /api/burst-videos` request body. */
export const burstVideosRequestSchema = z.object({
  characterSheets: characterSheetsFieldSchema,
  propSheets: propSheetsFieldSchema,
  sceneBrief: z
    .string()
    .max(SCENE_BRIEF_MAX_LENGTH)
    .optional()
    .describe("Optional scene description or dramatic action brief."),
  sceneStillDataUri: mediaRefFieldSchema.describe(
    "Base64 data URI or local /generated/ URL of the uploaded 16:9 scene visual still."
  ),
  threadId: threadIdFieldSchema,
})

/** Schema for `POST /api/casting-variants` request body. */
export const castingVariantsRequestSchema = z.object({
  selfieDataUri: mediaRefFieldSchema.describe(
    "Base64 data URI or local /generated/ URL of the uploaded user selfie."
  ),
  steeringNotes: z
    .string()
    .max(STEERING_NOTES_MAX_LENGTH)
    .optional()
    .describe("Optional 1-line creative direction or world/era steering note."),
  threadId: threadIdFieldSchema,
})

/** Schema for `POST /api/character-sheets` request body. */
export const characterSheetRequestSchema = z.object({
  label: z
    .string()
    .max(EXTRA_CHARACTER_LABEL_MAX_LENGTH)
    .optional()
    .describe(
      "Name of an additional character (slots 11–15). Ignored for slots 1–10, where the server assigns Character 01–10 from variantNumber."
    ),
  threadId: threadIdFieldSchema,
  transformation: z
    .string()
    .min(1)
    .describe("Physical transformation notes from the selected variant."),
  variantImageUrl: z
    .string()
    .min(1)
    .max(MAX_DATA_URI_LENGTH)
    .describe("Public path or data URI of the selected 3:4 portrait."),
  variantNumber: z
    .number()
    .int()
    .min(1)
    .max(MAX_CAST_SIZE)
    .describe("1-based cast slot (1 to 15)."),
  wardrobe: z
    .string()
    .min(1)
    .describe("Wardrobe and collar notes from the selected variant."),
})

/** Schema for `DELETE /api/media` request body (cleaning up local filesystem media for a deleted thread). */
export const deleteMediaRequestSchema = z.object({
  urls: z
    .array(z.string().min(1).max(MAX_DATA_URI_LENGTH))
    .max(DELETE_MEDIA_MAX_URLS)
    .describe("Public /generated/... media paths to remove from disk."),
})

/** Schema for a Step 07 still passed to the Epic Director as a reference. */
export const directorFrameRefSchema = z.object({
  burstId: z.enum(BURST_IDS),
  caption: z.string().max(FRAME_CAPTION_MAX_LENGTH),
  imageUrl: z.string().min(1).max(MAX_DATA_URI_LENGTH),
  timestampSeconds: z.number().finite().min(0),
})

/** Reusable schema for the stills attached to a Director request. */
const directorFramesFieldSchema = z
  .array(directorFrameRefSchema)
  .min(1)
  .max(MAX_DIRECTOR_FRAMES)
  .describe("Selected Step 07 stills, appended after the character sheets.")

/** Reusable schema for the setpiece duration (15, 20, or 30 seconds). */
const directorDurationFieldSchema = z
  .number()
  .refine(
    (value) => (DIRECTOR_DURATION_OPTIONS as readonly number[]).includes(value),
    {
      message: `Duration must be one of ${DIRECTOR_DURATION_OPTIONS.join(", ")} seconds.`,
    }
  )
  .describe("Setpiece duration in seconds.")

/** Schema for a single Epic Director variation produced by the agent tool. */
export const directorVideoItemSchema = z.object({
  prompt: z
    .string()
    .min(DIRECTOR_PROMPT_MIN_LENGTH)
    .max(DIRECTOR_PROMPT_MAX_LENGTH)
    .describe(
      "Complete paste-ready Seedance 2.5 prompt opening with the @Image role map, followed by timed stages with end states, visual treatment, and Maintain Consistency."
    ),
  stageArchitecture: z
    .string()
    .min(1)
    .max(DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH)
    .describe(
      "Compact stage architecture (time, event, composition, end state per beat) plus Maintain Consistency."
    ),
  styleLabel: z
    .string()
    .min(1)
    .max(120)
    .describe("Director-informed grammar and distinct frame grammar label."),
})

/** Schema for `POST /api/director-videos` request body. */
export const directorVideosRequestSchema = z.object({
  brief: z
    .string()
    .max(DIRECTOR_BRIEF_MAX_LENGTH)
    .optional()
    .describe("Optional concept brief for the Epic Director."),
  characterSheets: characterSheetsFieldSchema,
  durationSeconds: directorDurationFieldSchema,
  frames: directorFramesFieldSchema,
  threadId: threadIdFieldSchema,
})

/** Schema for `POST /api/director-story-ideas` request body. */
export const directorStoryIdeasRequestSchema = z.object({
  bursts: z
    .array(
      z.object({
        burstId: z.enum(BURST_IDS),
        grammar: z.string().min(1).max(120),
        prompt: z.string().min(1).max(BURST_PROMPT_CONTEXT_MAX_LENGTH),
        title: z.string().min(1).max(120),
      })
    )
    .min(1)
    .max(BURST_VIDEO_COUNT)
    .describe("Burst clips that finished rendering."),
  characterLabels: z
    .array(z.string().min(1).max(PROP_LABEL_MAX_LENGTH))
    .min(1)
    .max(MAX_CAST_SIZE),
  propLabels: z
    .array(z.string().min(1).max(PROP_LABEL_MAX_LENGTH))
    .max(MAX_PROP_SHEETS)
    .optional(),
  sceneBrief: z
    .string()
    .max(SCENE_BRIEF_MAX_LENGTH)
    .optional()
    .describe("Optional Step 04 scene description."),
})

/** Structured output the Epic Director returns when suggesting story loglines. */
export const directorStoryIdeasOutputSchema = z.object({
  ideas: z
    .array(
      z.object({
        genre: z
          .enum(DIRECTOR_STORY_IDEA_GENRES)
          .describe("The genre this logline covers. One card per genre."),
        logline: z
          .string()
          .min(1)
          .describe(
            "One Simplified Technical English logline of one or two short sentences. Do not include the genre name."
          ),
      })
    )
    .length(DIRECTOR_STORY_IDEA_COUNT)
    .describe(
      `Exactly ${DIRECTOR_STORY_IDEA_COUNT} loglines in Simplified Technical English, one for each genre.`
    ),
})

/** Schema for a single face variant item passed to the `generateFaceVariants` agent tool. */
export const faceVariantItemSchema = z.object({
  prompt: z
    .string()
    .min(FACE_VARIANT_PROMPT_MIN_LENGTH)
    .describe(
      "Complete copy-ready Seedream 5.0 Pro image generation prompt embedding the Identity Anchor verbatim."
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

/** Schema for the `generateBurstVideos` tool input called by the Burst Shooting Director agent. */
export const generateBurstVideosInputSchema = z.object({
  bursts: z
    .array(burstVideoItemSchema)
    .length(BURST_VIDEO_COUNT)
    .describe("Exactly 6 5-second burst video specifications (A through F)."),
})

/** Schema for the `generateDirectorVideos` tool input called by the Epic Director agent. */
export const generateDirectorVideosInputSchema = z.object({
  videos: z
    .array(directorVideoItemSchema)
    .length(DIRECTOR_VIDEO_COUNT)
    .describe("Exactly 3 distinct variations, each rendered as a draft video."),
})

/** Schema for the `generateFaceVariants` tool input called by the Face Variation Casting Director agent. */
export const generateFaceVariantsInputSchema = z.object({
  coherenceNote: z
    .string()
    .min(1)
    .describe("1-line summary of the shared world, era, and film stock look."),
  identityAnchor: z
    .string()
    .min(IDENTITY_ANCHOR_MIN_LENGTH)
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

/** Inferred TypeScript type for `generateBurstVideosInputSchema`. */
export type GenerateBurstVideosInput = z.infer<
  typeof generateBurstVideosInputSchema
>

/** Inferred TypeScript type for `generateDirectorVideosInputSchema`. */
export type GenerateDirectorVideosInput = z.infer<
  typeof generateDirectorVideosInputSchema
>

/** Inferred TypeScript type for `generateFaceVariantsInputSchema`. */
export type GenerateFaceVariantsInput = z.infer<
  typeof generateFaceVariantsInputSchema
>

/** Schema for `POST /api/media` request body (persisting uploaded reference media to local filesystem). */
export const persistMediaRequestSchema = z.object({
  category: z
    .enum(GENERATED_MEDIA_CATEGORIES)
    .default(DEFAULT_MEDIA_CATEGORY)
    .describe("Target subdirectory under public/generated/."),
  dataUri: z
    .string()
    .min(10)
    .max(MAX_DATA_URI_LENGTH)
    .describe("Base64 data URI or existing /generated/ path."),
  prefix: z
    .string()
    .min(1)
    .max(MEDIA_PREFIX_MAX_LENGTH)
    .default(MEDIA_PREFIX_DEFAULT)
    .describe("Descriptive filename prefix."),
  threadId: threadIdFieldSchema,
})

/** Schema for regenerating a single 5-second burst video clip from its stored specification. */
export const regenerateBurstVideoRequestSchema = z.object({
  burst: burstVideoItemSchema,
  characterSheets: characterSheetsFieldSchema,
  propSheets: propSheetsFieldSchema,
  sceneStillDataUri: mediaRefFieldSchema.describe(
    "Base64 data URI or local /generated/ URL of the uploaded 16:9 scene visual still."
  ),
  threadId: threadIdFieldSchema,
})

/** Schema for regenerating a single Epic Director draft from its stored specification. */
export const regenerateDirectorVideoRequestSchema = z.object({
  characterSheets: characterSheetsFieldSchema,
  durationSeconds: directorDurationFieldSchema,
  frames: directorFramesFieldSchema,
  threadId: threadIdFieldSchema,
  video: directorVideoItemSchema.extend({
    variationNumber: z
      .union([z.literal(1), z.literal(2), z.literal(3)])
      .describe("1-based variation slot (1 to 3)."),
  }),
})

/** Schema for regenerating a single face variant portrait from its stored specification. */
export const regenerateVariantRequestSchema = z.object({
  selfieDataUri: mediaRefFieldSchema.describe(
    "Base64 data URI or local /generated/ URL of the uploaded user selfie."
  ),
  threadId: threadIdFieldSchema,
  variant: faceVariantItemSchema,
})

/** Schema for `PATCH /api/media` request body (thread media folder rename). */
export const renameThreadMediaRequestSchema = z.object({
  fromThreadId: z
    .string()
    .min(1)
    .max(THREAD_ID_MAX_LENGTH)
    .describe("Existing thread identifier whose media folder is renamed."),
  toThreadId: z
    .string()
    .min(1)
    .max(THREAD_ID_MAX_LENGTH)
    .describe("New thread identifier (e.g. YYYY-MM-DD-HHmmss)."),
})

/** Schema for the `selectBurstFrames` tool input called by the Frame Selects Editor agent. */
export const selectBurstFramesInputSchema = z.object({
  selects: z
    .array(
      z.object({
        caption: z
          .string()
          .min(1)
          .max(FRAME_CAPTION_MAX_LENGTH)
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

/** Inferred TypeScript type for `selectBurstFramesInputSchema`. */
export type SelectBurstFramesInput = z.infer<
  typeof selectBurstFramesInputSchema
>

/** Schema for completing one Epic Director draft at 1080p (`POST /api/director-videos/upscale`). */
export const upscaleDirectorVideoRequestSchema = z.object({
  draftId: z
    .string()
    .min(1)
    .max(256)
    .describe("fal.ai draft_id returned when the draft was rendered."),
  draftModelId: z
    .enum(
      Object.keys(DIRECTOR_DRAFT_COMPLETE_MODEL_IDS) as [
        DirectorDraftModelId,
        ...DirectorDraftModelId[],
      ]
    )
    .describe("fal.ai endpoint that rendered the draft."),
  threadId: threadIdFieldSchema,
  variationNumber: z
    .union([z.literal(1), z.literal(2), z.literal(3)])
    .describe("1-based variation slot (1 to 3)."),
})
