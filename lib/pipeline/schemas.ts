import { z } from "zod"

import { MEDIA_PROVIDER_IDS } from "./providers/provider-ids"

import {
  AGENT_PROVIDER_IDS,
  BURST_IDS,
  BURST_PROMPT_CONTEXT_MAX_LENGTH,
  BURST_PROMPT_MAX_LENGTH,
  BURST_PROMPT_MIN_LENGTH,
  BURST_VIDEO_COUNT,
  BURST_VIDEO_RESOLUTIONS,
  CAMERA_LOOK_LINE_MAX_LENGTH,
  CASTING_VIVIDNESS_LEVELS,
  DEFAULT_MEDIA_CATEGORY,
  DELETE_MEDIA_MAX_URLS,
  DIRECTOR_BRIEF_MAX_LENGTH,
  DIRECTOR_CHAT_HISTORY_LIMIT,
  DIRECTOR_CHAT_MAX_TAKES,
  DIRECTOR_CHAT_MESSAGE_MAX_LENGTH,
  DIRECTOR_DRAFT_COMPLETE_MODEL_IDS,
  DIRECTOR_DURATION_OPTIONS,
  DIRECTOR_MAX_DURATION_SECONDS,
  DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH,
  DIRECTOR_PROMPT_MAX_LENGTH,
  DIRECTOR_PROMPT_MIN_LENGTH,
  DIRECTOR_TECHNIQUE_IDS,
  DIRECTOR_VIDEO_COUNT,
  type DirectorDraftModelId,
  EXTRA_CHARACTER_LABEL_MAX_LENGTH,
  FAL_API_KEY_MAX_LENGTH,
  IMAGE_MODEL_IDS,
  FACE_VARIANT_COUNT,
  FACE_VARIANT_PROMPT_MIN_LENGTH,
  FRAME_CAPTION_MAX_LENGTH,
  GENERATED_MEDIA_CATEGORIES,
  getBurstDurationSeconds,
  IDENTITY_ANCHOR_MIN_LENGTH,
  isSceneDigestBurst,
  LIGHT_LOCK_MIN_LENGTH,
  MAX_CAST_SIZE,
  MAX_CHARACTER_VOICES,
  MAX_DATA_URI_LENGTH,
  MAX_DIRECTOR_FRAMES,
  MAX_PROP_SHEETS,
  MAX_REFERENCE_IMAGES,
  MAX_SCENE_IMAGES,
  MAX_WARDROBE_IMAGES,
  MEDIA_PREFIX_DEFAULT,
  normalizeBurstIds,
  PERFORMANCE_NOTES_MAX_LENGTH,
  PREVIZ_MAX_EXTRAS,
  PREVIZ_MAX_SET_PIECES,
  PREVIZ_POSES,
  PREVIZ_SET_KINDS,
  MEDIA_PREFIX_MAX_LENGTH,
  PROP_LABEL_MAX_LENGTH,
  SCENE_BRIEF_MAX_LENGTH,
  SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH,
  SCENE_DIGEST_FRAME_CANDIDATE_MAX,
  SCENE_DIGEST_SHOT_CAMERA_MAX_LENGTH,
  SCENE_DIGEST_SHOT_COUNT,
  SCENE_DIGEST_SHOT_VISUAL_MAX_LENGTH,
  SCENE_STYLE_BLEND_MAX_LENGTH,
  SHOT_ACTION_MAX_LENGTH,
  SHOT_CAMERA_MAX_LENGTH,
  SHOT_DIALOGUE_MAX_LENGTH,
  SHOT_LIST_MAX_SHOTS,
  SHOT_LIST_MIN_SHOTS,
  SHOT_MIN_DURATION_SECONDS,
  STEERING_NOTES_MAX_LENGTH,
  THREAD_ID_MAX_LENGTH,
  VIDEO_MODEL_IDS,
  VIDEO_SHEET_DURATION_SECONDS,
  VIDEO_SHEET_PROMPT_MAX_LENGTH,
  VIDEO_SHEET_PROMPT_MIN_LENGTH,
  VOICE_ACCENT_MAX_LENGTH,
  VOICE_OPTION_IDS,
  VOICE_OPTIONS_COUNT,
  VOICE_PROMPT_MAX_LENGTH,
  WARDROBE_NOTES_MAX_LENGTH,
} from "./constants"
import type { BurstId } from "./types"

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

/** Optional studio agent provider override (`openai` API or local `codex` app-server). */
const agentProviderFieldSchema = z
  .enum(AGENT_PROVIDER_IDS)
  .optional()
  .describe("Studio agent backend provider override (`openai` or `codex`).")

/** Optional media provider (fal, Replicate, or Pika API) that renders the request. Defaults to fal. */
const mediaProviderFieldSchema = z
  .enum(MEDIA_PROVIDER_IDS)
  .optional()
  .describe("Media generation provider. Defaults to fal.")

/** Optional image model selector shared by the casting, sheet, and previz routes. */
const imageModelFieldSchema = z
  .enum(IMAGE_MODEL_IDS)
  .optional()
  .describe("Image model for generation. Defaults to Nano Banana 3.")

/** Optional video model selector shared by the burst and director routes. */
const videoModelFieldSchema = z
  .enum(VIDEO_MODEL_IDS)
  .optional()
  .describe("Video model for generation. Defaults to Seedance 2.6.")

/** Optional Epic Director prompting technique override (`scene-director-seedance` or `scene-director-muse`). */
const directorTechniqueFieldSchema = z
  .enum(DIRECTOR_TECHNIQUE_IDS)
  .optional()
  .describe(
    "Prompting technique override ('scene-director-seedance' 16-slot spine or 'scene-director-muse' 8-section structure). Defaults to the active video model's technique."
  )

/** Optional vividness / avant-gardeness tier for Step 02 Face Variation Casting. */
const castingVividnessFieldSchema = z
  .enum(CASTING_VIVIDNESS_LEVELS)
  .optional()
  .describe(
    "Casting vividness / avant-gardeness tier (low, medium, or high). Defaults to medium."
  )

/** Optional additional reference photos of the same subject for stronger likeness. */
const referenceImagesFieldSchema = z
  .array(mediaRefFieldSchema)
  .min(1)
  .max(MAX_REFERENCE_IMAGES)
  .optional()
  .describe(
    "Optional multiple reference photos of the same person (1 to 5 angles) for stronger facial likeness."
  )

/** How `referenceImageUrls` combine with `variantImageUrl` when generating a character sheet. */
const characterSheetReferenceModeSchema = z
  .enum(["direct", "supplementary"])
  .optional()
  .describe(
    "Whether additional person reference images are co-equal direct photos ('direct') or supplementary likeness angles behind a styled casting portrait ('supplementary')."
  )

/** Optional reference images of clothing/wardrobe for a character to wear. */
const wardrobeImagesFieldSchema = z
  .array(mediaRefFieldSchema)
  .max(MAX_WARDROBE_IMAGES)
  .optional()
  .describe(
    "Optional reference images of clothing or wardrobe for the character to wear."
  )

/** Optional text note describing a character's clothing/wardrobe. */
const wardrobeNotesFieldSchema = z
  .string()
  .max(WARDROBE_NOTES_MAX_LENGTH)
  .optional()
  .describe(
    "Optional text description of the clothing or wardrobe for the character to wear."
  )

/** Optional ordered scene mood board image references (1–6 images; 2+ enables mood board mode). */
const sceneStillDataUrisFieldSchema = z
  .array(mediaRefFieldSchema)
  .min(1)
  .max(MAX_SCENE_IMAGES)
  .optional()
  .describe(
    "Optional ordered scene reference images (1 location still or 2–6 mood board images)."
  )

/** Optional blended visual style description synthesized from a multi-image scene mood board. */
const sceneStyleBlendFieldSchema = z
  .string()
  .max(SCENE_STYLE_BLEND_MAX_LENGTH)
  .optional()
  .describe(
    "Optional blended visual style description synthesized from a multi-image scene mood board."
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

/**
 * Character sheets plus each character's optional voice and video sheet, as the
 * Epic Director endpoints receive them. Voices and video sheets are persisted
 * `/generated/` files.
 */
const directorCastFieldSchema = z
  .array(
    burstCharacterSheetRefSchema.extend({
      signatureNotes: z
        .string()
        .max(PERFORMANCE_NOTES_MAX_LENGTH)
        .optional()
        .describe(
          "Optional signature moves or vocal/expression notes for this character."
        ),
      videoSheetUrl: z
        .string()
        .startsWith("/generated/")
        .max(MAX_DATA_URI_LENGTH)
        .optional()
        .describe("Public /generated/ MP4 of this character's video sheet."),
      voiceAccent: z
        .string()
        .trim()
        .max(VOICE_ACCENT_MAX_LENGTH)
        .optional()
        .describe("Optional voice accent override for this character."),
      voiceAudioUrl: z
        .string()
        .startsWith("/generated/")
        .max(MAX_DATA_URI_LENGTH)
        .optional()
        .describe("Public /generated/ MP3 of this character's voice."),
    })
  )
  .min(1)
  .max(MAX_CAST_SIZE)
  .refine(
    (cast) =>
      cast.filter((ref) => ref.voiceAudioUrl).length <= MAX_CHARACTER_VOICES,
    { message: `At most ${MAX_CHARACTER_VOICES} character voices per render.` }
  )
  .describe(
    "Generated 16:9 Three-Panel Body Composite character sheets, each with its voice and optional video sheet."
  )

/** Schema for a single prop sheet reference passed to Casting, Character Sheets, or Bursts. */
export const burstPropSheetRefSchema = z.object({
  imageUrl: z.string().min(1).max(MAX_DATA_URI_LENGTH),
  label: z.string().trim().min(1).max(PROP_LABEL_MAX_LENGTH),
})

/** Reusable schema for optional attached prop sheets across Casting, Character Sheets, and Bursts. */
const propSheetsFieldSchema = z
  .array(burstPropSheetRefSchema)
  .max(MAX_PROP_SHEETS)
  .optional()
  .describe(
    "Optional user-uploaded prop sheets (logos, jewelry, or signature objects)."
  )

/** Optional previz blocking frame sent to the Burst Shooting Director as the last reference. */
const previzImageFieldSchema = mediaRefFieldSchema
  .optional()
  .describe("Optional previz blocking frame, appended after the prop sheets.")

/** Reusable schema for the burst output resolution (`480p` draft on draft-capable models, `720p`, `1080p`, or `4k`). */
const burstResolutionFieldSchema = z
  .enum(BURST_VIDEO_RESOLUTIONS)
  .optional()
  .describe(
    "Output resolution for burst clips (480p draft on draft-capable models, 720p, 1080p, or 4k). Defaults to 1080p."
  )

/** Schema for a single burst video item produced by the Burst Shooting Director agent tool. */
export const burstVideoItemSchema = z.object({
  burstId: z.enum(BURST_IDS).describe("Burst identifier from A through G."),
  grammar: z
    .string()
    .min(1)
    .describe(
      "Camera grammar axis (3D Orbit, Camera, Angle, Focal length, Framing, Occlusion) or Scene Digest for G."
    ),
  prompt: z
    .string()
    .min(BURST_PROMPT_MIN_LENGTH)
    .max(BURST_PROMPT_MAX_LENGTH)
    .describe(
      "Complete video prompt for this burst: for A–F, a 5-second frozen-instant high-speed strobe motor-drive prompt (20–25 high-contrast smash cuts) opening with a LOOK paragraph (Simulated footage shot on ... describing the still's cinematic look) followed by the locked-off Camera Block, with every cut composed off-center; for G (Scene Digest), a 30-second timed hard-cut digest structured with VISUAL STYLE & FINISH, optional TIME OF DAY & LIGHTING LOCK, EDITING RULE (60 × 0.5s hard cuts), role-aware CAST & DESIGN LOCK (@Image1..@Image8), optional DIRECTOR NOTES, explicit 60-shot TIMED SHOTS schedule, and SOUND + CONSTRAINTS."
    ),
  title: z
    .string()
    .min(1)
    .describe("Display title for the burst (e.g. 'Burst E — Framing' or 'Burst G — Scene Digest')."),
})

/** Schema for `POST /api/burst-frames` request body. */
export const burstFramesRequestSchema = z.object({
  agentProvider: agentProviderFieldSchema,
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
export const burstVideosRequestSchema = z
  .object({
    agentProvider: agentProviderFieldSchema,
    burstIds: z
      .array(z.enum(BURST_IDS))
      .min(1)
      .max(BURST_VIDEO_COUNT)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "Burst IDs must be unique.",
      })
      .optional()
      .describe(
        "Selected burst method identifiers (A through G) to shoot. Defaults to Framing (E)."
      ),
    cameraLookLine: z
      .string()
      .max(CAMERA_LOOK_LINE_MAX_LENGTH)
      .optional()
      .describe(
        "Optional Camera Report look line used for Burst G VISUAL STYLE & FINISH when no mood board style blend is set."
      ),
    characterSheets: characterSheetsFieldSchema,
    previzImage: previzImageFieldSchema,
    propSheets: propSheetsFieldSchema,
    resolution: burstResolutionFieldSchema,
    sceneBrief: z
      .string()
      .max(SCENE_BRIEF_MAX_LENGTH)
      .optional()
      .describe(
        "Optional scene description, dramatic action brief, or full verbatim screenplay scene for Burst G."
      ),
    sceneDirectorNotes: z
      .string()
      .max(SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH)
      .optional()
      .describe(
        "Optional user look note (up to 600 chars) injected as DIRECTOR NOTES in Burst G Scene Digest."
      ),
    sceneStillDataUri: mediaRefFieldSchema
      .optional()
      .describe(
        "Base64 data URI or local /generated/ URL of the primary uploaded 16:9 scene visual still. Required for bursts A–F; optional when shooting Burst G only."
      ),
    sceneStillDataUris: sceneStillDataUrisFieldSchema,
    sceneStyleBlend: sceneStyleBlendFieldSchema,
    threadId: threadIdFieldSchema,
    videoModel: videoModelFieldSchema,
    mediaProvider: mediaProviderFieldSchema,
  })
  .superRefine((data, ctx) => {
    const effectiveBurstIds = normalizeBurstIds(data.burstIds)
    const requiresSceneStill = effectiveBurstIds.some(
      (id) => !isSceneDigestBurst(id)
    )
    const hasSceneStill =
      Boolean(data.sceneStillDataUri) ||
      (data.sceneStillDataUris?.length ?? 0) > 0
    if (requiresSceneStill && !hasSceneStill) {
      ctx.addIssue({
        code: "custom",
        message: "A scene visual still is required for camera bursts A–F.",
        path: ["sceneStillDataUri"],
      })
    }
  })

/** Schema for `POST /api/casting-variants` request body. */
export const castingVariantsRequestSchema = z.object({
  agentProvider: agentProviderFieldSchema,
  imageModel: imageModelFieldSchema,
  mediaProvider: mediaProviderFieldSchema,
  propSheets: propSheetsFieldSchema,
  selfieDataUri: mediaRefFieldSchema.describe(
    "Base64 data URI or local /generated/ URL of the primary uploaded user selfie."
  ),
  selfieDataUris: referenceImagesFieldSchema,
  steeringNotes: z
    .string()
    .max(STEERING_NOTES_MAX_LENGTH)
    .optional()
    .describe("Optional 1-line creative direction or world/era steering note."),
  threadId: threadIdFieldSchema,
  vividness: castingVividnessFieldSchema,
  wardrobeImages: wardrobeImagesFieldSchema,
  wardrobeNotes: wardrobeNotesFieldSchema,
})

/** Schema for `POST /api/character-sheets` request body. */
export const characterSheetRequestSchema = z.object({
  facialWireframe: z
    .boolean()
    .optional()
    .default(true)
    .describe(
      "When true, the Portrait panel carries a lime-green facial topology wireframe."
    ),
  imageModel: imageModelFieldSchema,
  mediaProvider: mediaProviderFieldSchema,
  label: z
    .string()
    .max(EXTRA_CHARACTER_LABEL_MAX_LENGTH)
    .optional()
    .describe(
      "Name of an additional character (slots 11–15). Ignored for slots 1–10, where the server assigns Character 01–10 from variantNumber."
    ),
  propSheets: propSheetsFieldSchema,
  referenceImageUrls: referenceImagesFieldSchema,
  referenceMode: characterSheetReferenceModeSchema,
  sceneLightingImageUrl: mediaRefFieldSchema
    .optional()
    .describe(
      "Optional uploaded scene still used strictly as a lighting reference when scene-lighting inheritance is enabled."
    ),
  sceneLightingStyleNote: sceneStyleBlendFieldSchema,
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
  wardrobeImageUrls: wardrobeImagesFieldSchema,
})

/** Schema for `DELETE /api/media` request body (cleaning up local filesystem media for a deleted thread). */
export const deleteMediaRequestSchema = z.object({
  urls: z
    .array(z.string().min(1).max(MAX_DATA_URI_LENGTH))
    .max(DELETE_MEDIA_MAX_URLS)
    .describe("Public /generated/... media paths to remove from disk."),
})

/** Schema for the Camera Report slice the Epic Director receives with a run. */
export const directorCameraReportSchema = z.object({
  lookLine: z
    .string()
    .trim()
    .min(1)
    .max(CAMERA_LOOK_LINE_MAX_LENGTH)
    .describe(
      "Paste-ready 'Shot on ...' paragraph describing the camera setup, visible optical effects, filtration/imperfections, light, print, and extracted 4-part Palette (primary, secondary, shadow, highlight) of the scene still."
    ),
})

/** Schema for one shot of a shot list, as the planner submits it and the Director receives it. */
export const shotListShotSchema = z.object({
  action: z
    .string()
    .trim()
    .min(1)
    .max(SHOT_ACTION_MAX_LENGTH)
    .describe(
      "One primary physical event, naming cast members by their labels."
    ),
  camera: z
    .string()
    .trim()
    .min(1)
    .max(SHOT_CAMERA_MAX_LENGTH)
    .describe(
      "Shot size, focal/spatial feel (camera distance and near/far spatial relationship), height or angle, subject placement in frame, and the grounded rig move (or locked)."
    ),
  dialogue: z
    .string()
    .trim()
    .max(SHOT_DIALOGUE_MAX_LENGTH)
    .describe(
      "Spoken lines as 'Name: line', one per line, written the way people actually talk: hedges, fragments, repetition, trailing off with '...'. A short delivery cue in parentheses after the name is allowed, e.g. 'Character 01 (cutting in): ...'. Empty string when no one speaks."
    ),
  durationSeconds: z
    .number()
    .int()
    .min(SHOT_MIN_DURATION_SECONDS)
    .max(DIRECTOR_MAX_DURATION_SECONDS)
    .describe("Whole seconds the shot runs, at least 3."),
})

/** A shot as the Director receives it: the planner's fields plus an optional `@Image` number for its storyboard still. */
const directorShotSchema = shotListShotSchema.extend({
  referenceImage: z.number().int().min(1).max(99).optional(),
})

/** Schema for a Step 08 still passed to the Epic Director as a reference. */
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
  .describe("Selected Step 08 stills, appended after the character sheets.")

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
      "Complete paste-ready video prompt (Scene Director Seedance 16-slot spine or Scene Director Muse eight-section structure) with grounded physical camera rig, visible optical effects and real-camera imperfections, focal-length spatial relationships, real-world physics, locked 4-part Independent Color System, and role-separated references."
    ),
  stageArchitecture: z
    .string()
    .min(1)
    .max(DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH)
    .describe(
      "Compact beat list (time, event, placement, end state per beat or shot) plus the Landing frame and Maintain consistency lines."
    ),
  styleLabel: z
    .string()
    .min(1)
    .max(120)
    .describe(
      "Label naming the shot type (continuous take or multi-shot cut) and its camera path."
    ),
})

/** Schema for `POST /api/director-videos` request body. */
export const directorVideosRequestSchema = z.object({
  agentProvider: agentProviderFieldSchema,
  shotList: z
    .array(directorShotSchema)
    .min(1)
    .max(SHOT_LIST_MAX_SHOTS)
    .optional()
    .describe("Optional shot list that drives the multi-shot cut (V2) only."),
  brief: z
    .string()
    .max(DIRECTOR_BRIEF_MAX_LENGTH)
    .optional()
    .describe("Optional concept brief for the Epic Director."),
  cameraReport: directorCameraReportSchema
    .optional()
    .describe("Optional Camera Report read from the scene still."),
  characterSheets: directorCastFieldSchema,
  directorTechnique: directorTechniqueFieldSchema,
  durationSeconds: directorDurationFieldSchema,
  frames: directorFramesFieldSchema,
  promptsOnly: z
    .boolean()
    .optional()
    .describe("Save the JSON + TXT prompts without rendering videos."),
  threadId: threadIdFieldSchema,
  videoModel: videoModelFieldSchema,
  mediaProvider: mediaProviderFieldSchema,
})

/** Slot of an Epic Director draft: `1` is the continuous shot, `2` is the multi-shot cut. */
const directorVariationNumberSchema = z
  .number()
  .int()
  .min(1)
  .max(DIRECTOR_VIDEO_COUNT)
  .describe("1-based video slot (1 = continuous shot, 2 = multi-shot cut).")

/** Schema for one revised draft the director proposes in chat. */
export const directorRevisionVideoSchema = directorVideoItemSchema.extend({
  changeNote: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .describe(
      "One short sentence naming what changed from the draft this revises."
    ),
  variationNumber: directorVariationNumberSchema,
})

/** Schema for the `proposeRevision` tool input called by the Epic Director in chat. */
export const proposeRevisionInputSchema = z.object({
  summary: z
    .string()
    .trim()
    .min(1)
    .max(400)
    .describe(
      "One or two plain sentences telling the user what the revision does."
    ),
  videos: z
    .array(directorRevisionVideoSchema)
    .min(1)
    .max(DIRECTOR_VIDEO_COUNT)
    .describe(
      "The revised drafts: only the slots that need to change, each slot at most once."
    ),
})

/** Inferred TypeScript type for `proposeRevisionInputSchema`. */
export type ProposeRevisionInput = z.infer<typeof proposeRevisionInputSchema>

/** Schema for one take (a pair, or a single, of drafts) sent to the director chat as context. */
const directorChatTakeSchema = z.object({
  takeNumber: z.number().int().min(1),
  videos: z
    .array(
      z.object({
        error: z.string().max(500).optional(),
        prompt: z.string().max(DIRECTOR_PROMPT_MAX_LENGTH),
        stageArchitecture: z
          .string()
          .max(DIRECTOR_PROMPT_ARCHITECTURE_MAX_LENGTH),
        status: z.enum(["error", "generating", "ready"]),
        styleLabel: z.string().max(120),
        variationNumber: directorVariationNumberSchema,
      })
    )
    .min(1)
    .max(DIRECTOR_VIDEO_COUNT),
})

/** Schema for one chat message sent to `POST /api/director-chat`. */
const directorChatMessageSchema = z.object({
  attachments: z
    .array(
      z.object({
        takeNumber: z.number().int().min(1),
        variationNumber: directorVariationNumberSchema,
      })
    )
    .max(DIRECTOR_CHAT_MAX_TAKES * DIRECTOR_VIDEO_COUNT)
    .optional(),
  proposal: z
    .object({
      state: z.enum(["dismissed", "pending", "rendered", "rendering"]),
      summary: z.string().max(400),
      videos: z
        .array(
          z.object({
            changeNote: z.string().max(240),
            variationNumber: directorVariationNumberSchema,
          })
        )
        .max(DIRECTOR_VIDEO_COUNT),
    })
    .optional(),
  role: z.enum(["assistant", "user"]),
  text: z.string().max(DIRECTOR_CHAT_MESSAGE_MAX_LENGTH),
})

/** Schema for `POST /api/director-chat` request body. */
export const directorChatRequestSchema = z.object({
  agentProvider: agentProviderFieldSchema,
  brief: z.string().max(DIRECTOR_BRIEF_MAX_LENGTH).optional(),
  cameraReport: directorCameraReportSchema.optional(),
  characterSheets: directorCastFieldSchema,
  directorTechnique: directorTechniqueFieldSchema,
  durationSeconds: directorDurationFieldSchema,
  frames: directorFramesFieldSchema,
  messages: z
    .array(directorChatMessageSchema)
    .min(1)
    .max(DIRECTOR_CHAT_HISTORY_LIMIT * 2)
    .describe("Conversation so far, ending with the user's newest message."),
  takes: z.array(directorChatTakeSchema).min(1).max(DIRECTOR_CHAT_MAX_TAKES),
  threadId: threadIdFieldSchema,
  videoModel: videoModelFieldSchema,
  mediaProvider: mediaProviderFieldSchema,
})

/** Schema for a single face variant item passed to the `generateFaceVariants` agent tool. */
export const faceVariantItemSchema = z.object({
  prompt: z
    .string()
    .min(FACE_VARIANT_PROMPT_MIN_LENGTH)
    .describe(
      "Complete copy-ready image generation prompt embedding the Identity Anchor verbatim."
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
    .min(1)
    .max(BURST_VIDEO_COUNT)
    .refine(
      (bursts) =>
        new Set(bursts.map((burst) => burst.burstId)).size === bursts.length,
      { message: "Each requested burstId must appear at most once." }
    )
    .describe(
      "Ordered burst video specifications (1 to 7, A through G: 5s for A–F, 30s for G Scene Digest)."
    ),
})

/**
 * Builds a strict `generateBurstVideos` tool input schema constrained to the
 * exact set of `requestedBurstIds` chosen by the user for this run.
 */
export function createGenerateBurstVideosInputSchema(
  requestedBurstIds: readonly [BurstId, ...BurstId[]]
) {
  const allowedIds = new Set<BurstId>(requestedBurstIds)
  const expectedCount = allowedIds.size
  const idList = [...allowedIds]
    .map((id) => `${id} (${getBurstDurationSeconds(id)}s)`)
    .join(", ")

  return z.object({
    bursts: z
      .array(
        burstVideoItemSchema.extend({
          burstId: z
            .enum(requestedBurstIds)
            .describe(`Requested burst identifier (${idList}).`),
        })
      )
      .length(expectedCount)
      .refine(
        (bursts) =>
          new Set(bursts.map((burst) => burst.burstId)).size === expectedCount,
        {
          message: `Submit each requested burstId (${[...allowedIds].join(", ")}) exactly once.`,
        }
      )
      .describe(
        `Exactly ${expectedCount} burst video ${expectedCount === 1 ? "specification" : "specifications"} in order (${idList}).`
      ),
  })
}

/** Schema for the `generateDirectorVideos` tool input called by the Epic Director agent. */
export const generateDirectorVideosInputSchema = z.object({
  videos: z
    .array(directorVideoItemSchema)
    .length(DIRECTOR_VIDEO_COUNT)
    .describe(
      "Exactly 2 videos in order: [0] the continuous shot, [1] the multi-shot cut. Each is rendered as a draft video."
    ),
})

/** Schema for the `generateFaceVariants` tool input called by the Face Variation Casting Director agent. */
export const generateFaceVariantsInputSchema = z.object({
  coherenceNote: z
    .string()
    .min(1)
    .describe(
      "1-line summary of what is held constant and how the 10 looks diverge."
    ),
  identityAnchor: z
    .string()
    .min(IDENTITY_ANCHOR_MIN_LENGTH)
    .describe(
      "Exact verbatim 25-40 word Identity Anchor embedded in all 10 prompts."
    ),
  lightLock: z
    .string()
    .min(LIGHT_LOCK_MIN_LENGTH)
    .describe(
      "Exact verbatim 40-60 word Cinematic Studio soft cinematic lighting lock (off-axis feathered soft key, 4600K-5000K, 1.5-2 stop negative/low fill ratio, no flat frontal fill, no harsh rim, smooth filmic highlight roll-off) embedded in all 10 prompts."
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

/** Schema for `POST /api/character-voices` request body (uploading a character's voice). */
export const uploadCharacterVoiceRequestSchema = z.object({
  dataUri: z
    .string()
    .min(10)
    .max(MAX_DATA_URI_LENGTH)
    .describe("Base64 data URI of the MP3, WAV, or M4A upload."),
  fileName: z.string().trim().min(1).max(200),
  slot: z.number().int().min(1).max(MAX_CAST_SIZE),
  threadId: threadIdFieldSchema,
})

/** Schema for `POST /api/character-voices/enhance` request body (enhancing an uploaded character voice). */
export const enhanceCharacterVoiceRequestSchema = z.object({
  mediaProvider: mediaProviderFieldSchema,
  audioUrl: z
    .string()
    .trim()
    .startsWith("/generated/")
    .max(500)
    .describe("Local /generated/ URL of the uploaded character voice MP3."),
  slot: z.number().int().min(1).max(MAX_CAST_SIZE),
  threadId: threadIdFieldSchema,
})

/** Schema for regenerating a single burst video clip from its stored specification. */
export const regenerateBurstVideoRequestSchema = z
  .object({
    burst: burstVideoItemSchema,
    characterSheets: characterSheetsFieldSchema,
    previzImage: previzImageFieldSchema,
    propSheets: propSheetsFieldSchema,
    resolution: burstResolutionFieldSchema,
    sceneStillDataUri: mediaRefFieldSchema
      .optional()
      .describe(
        "Base64 data URI or local /generated/ URL of the primary uploaded 16:9 scene visual still. Required for bursts A–F; optional for Burst G."
      ),
    sceneStillDataUris: sceneStillDataUrisFieldSchema,
    threadId: threadIdFieldSchema,
    videoModel: videoModelFieldSchema,
    mediaProvider: mediaProviderFieldSchema,
  })
  .superRefine((data, ctx) => {
    const hasSceneStill =
      Boolean(data.sceneStillDataUri) ||
      (data.sceneStillDataUris?.length ?? 0) > 0
    if (!isSceneDigestBurst(data.burst.burstId) && !hasSceneStill) {
      ctx.addIssue({
        code: "custom",
        message: "A scene visual still is required for camera bursts A–F.",
        path: ["sceneStillDataUri"],
      })
    }
  })

/** Schema for regenerating a single Epic Director draft from its stored specification. */
export const regenerateDirectorVideoRequestSchema = z.object({
  characterSheets: directorCastFieldSchema,
  directorTechnique: directorTechniqueFieldSchema,
  durationSeconds: directorDurationFieldSchema,
  frames: directorFramesFieldSchema,
  promptsOnly: z.boolean().optional(),
  threadId: threadIdFieldSchema,
  video: directorVideoItemSchema.extend({
    variationNumber: z
      .union([z.literal(1), z.literal(2)])
      .describe("1-based video slot (1 to 2)."),
  }),
  videoModel: videoModelFieldSchema,
  mediaProvider: mediaProviderFieldSchema,
})

/** Schema for regenerating a single face variant portrait from its stored specification. */
export const regenerateVariantRequestSchema = z.object({
  imageModel: imageModelFieldSchema,
  mediaProvider: mediaProviderFieldSchema,
  propSheets: propSheetsFieldSchema,
  selfieDataUri: mediaRefFieldSchema.describe(
    "Base64 data URI or local /generated/ URL of the primary uploaded user selfie."
  ),
  selfieDataUris: referenceImagesFieldSchema,
  threadId: threadIdFieldSchema,
  variant: faceVariantItemSchema,
  wardrobeImages: wardrobeImagesFieldSchema,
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

/** Schema for `POST /api/scene-camera-report` request body. */
export const sceneCameraReportRequestSchema = z.object({
  agentProvider: agentProviderFieldSchema,
  sceneStillDataUri: mediaRefFieldSchema.describe(
    "Base64 data URI or local /generated/ URL of the primary uploaded scene visual still."
  ),
  sceneStillDataUris: sceneStillDataUrisFieldSchema,
})

/** Schema for `POST /api/wardrobe-description` request body. */
export const wardrobeDescriptionRequestSchema = z.object({
  agentProvider: agentProviderFieldSchema,
  wardrobeImages: z
    .array(mediaRefFieldSchema)
    .min(1)
    .max(MAX_WARDROBE_IMAGES)
    .describe(
      "Uploaded wardrobe reference image(s) to analyze into a concise outfit description."
    ),
})

const previzMetresSchema = z.number().min(-100).max(100)

const previzVec3Schema = z.object({
  x: previzMetresSchema,
  y: previzMetresSchema,
  z: previzMetresSchema,
})

const previzSubjectIdSchema = z.string().min(1).max(80)

/** Schema for one character or prop the layout agent places. */
const previzPlacementSchema = z.object({
  assetId: previzSubjectIdSchema.describe(
    "The asset id given for this character or prop, copied exactly."
  ),
  height: z
    .number()
    .min(0.05)
    .max(8)
    .describe(
      "Real-world height in metres of the figure, or the largest dimension of the prop."
    ),
  pose: z
    .enum(PREVIZ_POSES)
    .describe("How the person is blocked: sitting on a seat or standing.")
    .optional(),
  x: previzMetresSchema.describe("Metres to the right of the floor centre."),
  yaw: z
    .number()
    .min(-360)
    .max(360)
    .describe("Degrees about the vertical axis. 0 faces the viewer (+z)."),
  z: previzMetresSchema.describe(
    "Metres toward the viewer from the floor centre."
  ),
})

/** Schema for one person who is not in the cast, drawn as a mannequin. */
const previzExtraSchema = z.object({
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional()
    .describe("Hex colour of the clothes, e.g. #3a4f7a."),
  height: z.number().min(0.5).max(2.3).describe("Standing height in metres."),
  label: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .describe('Short name from the brief, e.g. "Woman 1".'),
  pose: z.enum(PREVIZ_POSES),
  x: previzMetresSchema,
  yaw: z.number().min(-360).max(360),
  z: previzMetresSchema,
})

/** Schema for one piece of set the layout agent places. */
const previzSetPieceSchema = z.object({
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional()
    .describe("Hex colour sampled from the scene still, e.g. #8a7f72."),
  depth: z.number().min(0.05).max(60),
  elevation: z
    .number()
    .min(0)
    .max(10)
    .optional()
    .describe(
      "Metres between the floor and the piece's base, e.g. 1 for a window or a notice board."
    ),
  height: z.number().min(0.05).max(20),
  kind: z
    .enum(PREVIZ_SET_KINDS)
    .describe(
      "What the piece is. Use box or cylinder only when nothing else fits."
    ),
  label: z.string().trim().min(1).max(40),
  width: z.number().min(0.05).max(60),
  x: previzMetresSchema,
  yaw: z.number().min(-360).max(360),
  z: previzMetresSchema,
})

/** Schema for the `submitPrevizLayout` tool input called by the Previz Layout Artist agent. */
export const submitPrevizLayoutInputSchema = z.object({
  camera: z
    .object({
      fov: z
        .number()
        .min(10)
        .max(100)
        .describe("Vertical field of view in degrees."),
      position: previzVec3Schema,
      target: previzVec3Schema,
    })
    .describe(
      "The shot camera that reproduces the framing of the scene still."
    ),
  extras: z
    .array(previzExtraSchema)
    .max(PREVIZ_MAX_EXTRAS)
    .describe(
      "Every person the scene calls for who is not a listed character."
    ),
  floorDepth: z.number().min(2).max(80).describe("Floor depth in metres."),
  floorWidth: z.number().min(2).max(80).describe("Floor width in metres."),
  peopleCount: z
    .number()
    .int()
    .min(0)
    .max(40)
    .describe(
      "How many people the brief and the scene still call for in total, counted before placing anyone."
    ),
  placements: z
    .array(previzPlacementSchema)
    .max(40)
    .describe("One placement for every character and prop listed."),
  setPieces: z
    .array(previzSetPieceSchema)
    .max(PREVIZ_MAX_SET_PIECES)
    .describe(
      "Labelled blocks standing in for walls, furniture, and vehicles."
    ),
})

/** Inferred TypeScript type for `submitPrevizLayoutInputSchema`. */
export type SubmitPrevizLayoutInput = z.infer<
  typeof submitPrevizLayoutInputSchema
>

/** Schema for `POST /api/previz-layout` request body. */
export const previzLayoutRequestSchema = z.object({
  agentProvider: agentProviderFieldSchema,
  sceneBrief: z.string().max(SCENE_BRIEF_MAX_LENGTH).optional(),
  sceneStillDataUri: mediaRefFieldSchema.describe(
    "Base64 data URI or local /generated/ URL of the primary uploaded scene visual still."
  ),
  sceneStillDataUris: sceneStillDataUrisFieldSchema,
  sceneStyleBlend: sceneStyleBlendFieldSchema,
  subjects: z
    .array(
      z.object({
        assetId: previzSubjectIdSchema,
        imageUrl: z.string().min(1).max(MAX_DATA_URI_LENGTH),
        label: z.string().min(1).max(EXTRA_CHARACTER_LABEL_MAX_LENGTH),
      })
    )
    .min(1)
    .max(MAX_CAST_SIZE + MAX_PROP_SHEETS),
})

/** Schema for `POST /api/previz-models` request body: one character or prop mesh. */
export const previzModelRequestSchema = z.object({
  kind: z.enum(["character", "prop"]),
  imageModel: imageModelFieldSchema,
  mediaProvider: mediaProviderFieldSchema,
  label: z.string().min(1).max(EXTRA_CHARACTER_LABEL_MAX_LENGTH),
  sourceImageUrl: z.string().min(1).max(MAX_DATA_URI_LENGTH),
  threadId: threadIdFieldSchema,
})

/** Schema for a single 0.5-second hard-cut shot in Burst G (30s Scene Digest). */
export const sceneDigestShotSchema = z.object({
  camera: z
    .string()
    .trim()
    .min(4)
    .max(SCENE_DIGEST_SHOT_CAMERA_MAX_LENGTH)
    .describe(
      "Focal length with FOV, camera angle/elevation, shot size, and locked-off rig (e.g. '24mm (84°), floor-level extreme wide, locked off' or '135mm (18°), macro insert right third, locked off')."
    ),
  visual: z
    .string()
    .trim()
    .min(10)
    .max(SCENE_DIGEST_SHOT_VISUAL_MAX_LENGTH)
    .describe(
      "One concrete visible 0.5-second story beat using exact @ImageN tags with a brief visual handle for characters/props, specific location, off-center placement, and observable action or detail (no buzzwords, no dialogue)."
    ),
})

/** Schema for the `submitSceneDigestShots` tool input called by the Burst G Scene Digest planner. */
export const submitSceneDigestShotsInputSchema = z.object({
  shots: z
    .array(sceneDigestShotSchema)
    .length(SCENE_DIGEST_SHOT_COUNT)
    .describe(
      `Exactly ${SCENE_DIGEST_SHOT_COUNT} ordered 0.5-second shots covering the full 30-second storyline chronologically, with extreme scale, angle, and focal-length contrast between every pair of adjacent shots.`
    ),
})

/** Inferred TypeScript type for `submitSceneDigestShotsInputSchema`. */
export type SubmitSceneDigestShotsInput = z.infer<
  typeof submitSceneDigestShotsInputSchema
>

/** Schema for the `submitShotList` tool input called by the Shot List Planner agent. */
export const submitShotListInputSchema = z.object({
  shots: z
    .array(shotListShotSchema)
    .min(SHOT_LIST_MIN_SHOTS)
    .max(SHOT_LIST_MAX_SHOTS)
    .describe("Ordered shots whose durations sum to the target duration."),
})

/** Inferred TypeScript type for `submitShotListInputSchema`. */
export type SubmitShotListInput = z.infer<typeof submitShotListInputSchema>

/** Schema for the `submitShotList` tool input in slot mode: one shot per slot. */
export const submitSlotShotListInputSchema = z.object({
  shots: z
    .array(shotListShotSchema)
    .min(1)
    .max(SHOT_LIST_MAX_SHOTS)
    .describe("Exactly one shot per slot, in slot order."),
})

/** One storyboard slot of a slot-mode planner request, aligned with `frames` by index. */
const shotListSlotSchema = z.object({
  durationSeconds: z
    .number()
    .int()
    .min(SHOT_MIN_DURATION_SECONDS)
    .max(DIRECTOR_MAX_DURATION_SECONDS),
  locked: shotListShotSchema
    .pick({ action: true, camera: true, dialogue: true })
    .optional()
    .describe(
      "Hand-written shot content for this slot. Fixed context, never rewritten."
    ),
})

/** Schema for `POST /api/shot-list` request body. */
export const shotListRequestSchema = z.object({
  agentProvider: agentProviderFieldSchema,
  slots: z
    .array(shotListSlotSchema)
    .min(1)
    .max(SHOT_LIST_MAX_SHOTS)
    .optional()
    .describe(
      "Slot mode: one entry per frame. The planner writes one shot per slot and keeps the given durations."
    ),
  characterSheets: characterSheetsFieldSchema,
  durationSeconds: directorDurationFieldSchema,
  frames: directorFramesFieldSchema,
})

/** Builds a `selectBurstFrames` input schema bounded to a specific candidate frame range. */
export function createSelectBurstFramesInputSchema(
  minFrameNumber = 1,
  maxFrameNumber = SCENE_DIGEST_FRAME_CANDIDATE_MAX
) {
  return z.object({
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
            .min(minFrameNumber)
            .max(maxFrameNumber)
            .describe("1-based candidate frame number (the NN in 'Frame NN')."),
        })
      )
      .min(1)
      .describe(
        "Every distinct, sharp, on-model frame (one per distinct cut) in chronological order."
      ),
  })
}

/** Schema for the `selectBurstFrames` tool input called by the Frame Selects Editor agent. */
export const selectBurstFramesInputSchema = createSelectBurstFramesInputSchema(
  1,
  SCENE_DIGEST_FRAME_CANDIDATE_MAX
)

/** Inferred TypeScript type for `selectBurstFramesInputSchema`. */
export type SelectBurstFramesInput = z.infer<
  typeof selectBurstFramesInputSchema
>

/** Short factual phrase field of a Camera Report. */
const cameraReportFieldSchema = z.string().trim().min(1).max(320)

/** Schema for the `submitCameraReport` tool input called by the Scene Camera Analyst agent. */
export const submitCameraReportInputSchema = z.object({
  aperture: cameraReportFieldSchema.describe(
    "Estimated aperture from depth of field, e.g. 'f/2.0' or 'T2.8'."
  ),
  cameraBody: cameraReportFieldSchema.describe(
    "Camera body, or the class of camera when the evidence cannot name one."
  ),
  captureFormat: cameraReportFieldSchema.describe(
    "Film or digital, and the gate or sensor size."
  ),
  colorPalette: cameraReportFieldSchema.describe(
    "Extracted 4-part Independent Color System from the scene still: primary colors, secondary colors, shadow colors, and highlight colors."
  ),
  confidence: z
    .enum(["high", "medium", "low"])
    .describe("How well the image supports the report as a whole."),
  filmStockOrSensor: cameraReportFieldSchema.describe(
    "Film stock, or the sensor family for digital capture."
  ),
  focalLength: cameraReportFieldSchema.describe(
    "Estimated focal length in millimetres, or a range for a zoom lens."
  ),
  grainAndPrint: cameraReportFieldSchema.describe(
    "Fine organic film grain, natural highlight diffusion/halation, slight optical aberrations, and the print or grade."
  ),
  iso: cameraReportFieldSchema.describe("Rated ISO, with any push or pull."),
  lenses: cameraReportFieldSchema.describe(
    "Lens family, prime or zoom, any optical diffusion filtration (e.g. Black Pro-Mist 1/8), and its visible optical character."
  ),
  lightingConditions: cameraReportFieldSchema.describe(
    "Studio or location, light source, direction, hardness, and colour temperature."
  ),
  lookLine: z
    .string()
    .trim()
    .min(40)
    .max(CAMERA_LOOK_LINE_MAX_LENGTH)
    .describe(
      "Paste-ready paragraph opening with 'Shot on' that pairs the camera, lens/filtration, stock or sensor with ISO, focal length, aperture, shutter, light, and print with the visible optical effects they produce, closing with 'Palette:' covering primary, secondary, shadow, and highlight colors."
    ),
  shutter: cameraReportFieldSchema.describe(
    "Estimated shutter speed, with the shutter angle (e.g. 180 degree at 24fps) when useful."
  ),
  tonalCharacter: cameraReportFieldSchema.describe(
    "Contrast, shadow depth, soft highlight roll-off, localized natural overexposure, restrained sharpness, and colour saturation."
  ),
})

/** Inferred TypeScript type for `submitCameraReportInputSchema`. */
export type SubmitCameraReportInput = z.infer<
  typeof submitCameraReportInputSchema
>

/** Schema for one mood board image's contribution returned by `submitMoodBoardReport`. */
export const sceneMoodBoardContributionSchema = z.object({
  contribution: z
    .string()
    .trim()
    .min(4)
    .max(200)
    .describe(
      "Concrete visual qualities (lighting, textures, palette, architecture, or optical feel) drawn from this image."
    ),
  imageIndex: z
    .number()
    .int()
    .min(1)
    .max(MAX_SCENE_IMAGES)
    .describe("1-based index of the mood board reference image."),
  role: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .describe(
      "Short 1–2 word role label such as 'Lighting', 'Palette', 'Architecture', 'Texture', 'Atmosphere', or 'Optics'."
    ),
})

/** Schema for the `submitMoodBoardReport` tool input called by the Scene Mood Board Analyst agent. */
export const submitMoodBoardReportInputSchema =
  submitCameraReportInputSchema.extend({
    imageContributions: z
      .array(sceneMoodBoardContributionSchema)
      .min(2)
      .max(MAX_SCENE_IMAGES)
      .describe(
        "Per-image breakdown stating what each uploaded mood board reference contributes to the unified style blend."
      ),
    styleBlend: z
      .string()
      .trim()
      .min(60)
      .max(SCENE_STYLE_BLEND_MAX_LENGTH)
      .describe(
        "Concrete, paste-ready blended visual world & style synthesis fusing all mood board references into one cohesive aesthetic (architecture/space, textures/materials, lighting philosophy, atmosphere, optical treatment, and how cast characters integrate into the blend)."
      ),
  })

/** Inferred TypeScript type for `submitMoodBoardReportInputSchema`. */
export type SubmitMoodBoardReportInput = z.infer<
  typeof submitMoodBoardReportInputSchema
>

/** Schema for saving a local fal.ai API key (`PUT /api/fal-key`). */
export const saveFalKeyRequestSchema = z.object({
  apiKey: z
    .string()
    .trim()
    .min(1, "Enter your fal.ai API key.")
    .max(FAL_API_KEY_MAX_LENGTH, "fal.ai API key is too long.")
    .refine(
      (value) => !/[\u0000-\u0020\u007F]/.test(value),
      "fal.ai API key cannot contain spaces or line breaks."
    ),
})

/** Schema for removing the UI-saved fal.ai API key override (`DELETE /api/fal-key`). */
export const clearFalKeyRequestSchema = z.object({}).strict()

/** Schema for saving a provider key (`PUT /api/provider-keys`). */
export const saveProviderKeyRequestSchema = saveFalKeyRequestSchema.extend({
  provider: z.enum(MEDIA_PROVIDER_IDS),
})

/** Schema for removing a UI-saved provider key (`DELETE /api/provider-keys`). */
export const clearProviderKeyRequestSchema = z
  .object({ provider: z.enum(MEDIA_PROVIDER_IDS) })
  .strict()

/** Schema for completing one 480p burst draft at 1080p (`POST /api/burst-videos/upscale`). */
export const upscaleBurstVideoRequestSchema = z.object({
  burstId: z.enum(BURST_IDS).describe("Burst identifier from A through G."),
  draftId: z
    .string()
    .min(1)
    .max(4096)
    .describe("fal.ai draft_id returned when the burst draft was rendered."),
  draftModelId: z
    .enum(
      Object.keys(DIRECTOR_DRAFT_COMPLETE_MODEL_IDS) as [
        DirectorDraftModelId,
        ...DirectorDraftModelId[],
      ]
    )
    .describe("fal.ai endpoint that rendered the burst draft."),
  threadId: threadIdFieldSchema,
})

/** Schema for completing one Epic Director draft at 1080p (`POST /api/director-videos/upscale`). */
export const upscaleDirectorVideoRequestSchema = z.object({
  draftId: z
    .string()
    .min(1)
    .max(4096)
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
    .union([z.literal(1), z.literal(2)])
    .describe("1-based video slot (1 to 2)."),
})

/** Schema for one contrasting voice option submitted by the Voice Designer agent. */
export const voiceDesignOptionItemSchema = z.object({
  optionId: z
    .enum(VOICE_OPTION_IDS)
    .describe("Audition option identifier: A, B, or C."),
  personaDescription: z
    .string()
    .trim()
    .min(10)
    .max(360)
    .describe(
      "1–2 concise sentences describing the person behind the voice (temperament, wit, posture, inner life — never pitch or speed metrics)."
    ),
  sampleLine: z
    .string()
    .trim()
    .min(10)
    .max(260)
    .describe(
      "Natural 12–22 word spoken audition line tailored to this character."
    ),
  seedAudioPrompt: z
    .string()
    .trim()
    .min(30)
    .max(VOICE_PROMPT_MAX_LENGTH)
    .describe(
      "Complete Seed Audio 1.5 prompt describing the person behind the voice, embedding sampleLine verbatim in quotes, and ending with the dry close-mic studio recording lock."
    ),
  title: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .describe("Evocative 2–4 word persona label (e.g. 'Calm & Dryly Witty')."),
})

/** Schema for the `generateVoiceOptions` tool input called by the Voice Designer agent. */
export const generateVoiceOptionsInputSchema = z.object({
  characterRead: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .describe("1-line forensic visual read of the character sheet."),
  options: z
    .array(voiceDesignOptionItemSchema)
    .length(VOICE_OPTIONS_COUNT)
    .refine(
      (options) =>
        new Set(options.map((option) => option.optionId)).size ===
        VOICE_OPTIONS_COUNT,
      { message: "Submit options A, B, and C exactly once each." }
    )
    .describe("Exactly 3 contrasting voice audition options (A, B, C)."),
})

/** Inferred TypeScript type for `generateVoiceOptionsInputSchema`. */
export type GenerateVoiceOptionsInput = z.infer<
  typeof generateVoiceOptionsInputSchema
>

/** Schema for `POST /api/voice-design` request body. */
export const voiceDesignRequestSchema = z.object({
  mediaProvider: mediaProviderFieldSchema,
  agentProvider: agentProviderFieldSchema,
  directionNote: z
    .string()
    .max(PERFORMANCE_NOTES_MAX_LENGTH)
    .optional()
    .describe("Optional user voice or performance direction note."),
  label: z
    .string()
    .trim()
    .min(1)
    .max(EXTRA_CHARACTER_LABEL_MAX_LENGTH)
    .describe("Character display name."),
  sheetImageUrl: mediaRefFieldSchema.describe(
    "Local /generated/ URL or base64 data URI of the 16:9 character sheet."
  ),
  slot: z.number().int().min(1).max(MAX_CAST_SIZE),
  steeringNotes: z.string().max(STEERING_NOTES_MAX_LENGTH).optional(),
  threadId: threadIdFieldSchema,
  transformation: z.string().max(1_000).optional(),
  voiceAccent: z
    .string()
    .trim()
    .max(VOICE_ACCENT_MAX_LENGTH)
    .optional()
    .describe("Optional requested voice accent (e.g. 'British (RP)', 'Scottish')."),
  wardrobe: z.string().max(1_000).optional(),
})

/** Schema for `PUT /api/voice-design` (re-synthesizing one Seed Audio 1.5 voice option). */
export const retryVoiceOptionRequestSchema = z.object({
  mediaProvider: mediaProviderFieldSchema,
  option: voiceDesignOptionItemSchema,
  slot: z.number().int().min(1).max(MAX_CAST_SIZE),
  threadId: threadIdFieldSchema,
})

/** Schema for the `generateVideoSheet` tool input called by the Video Sheet Director agent. */
export const generateVideoSheetInputSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(VIDEO_SHEET_PROMPT_MIN_LENGTH)
    .max(VIDEO_SHEET_PROMPT_MAX_LENGTH)
    .describe(
      "Complete paste-ready 10-second split-screen Character Video Sheet prompt (left half: locked talking head close-up with face/expressions/voice; right half: simultaneous locked silent full-body 360-degree turnaround with signature move)."
    ),
  signatureMoveSummary: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .describe(
      "1-line summary of the expressions and signature move choreographed in the video sheet."
    ),
  spokenLine: z
    .string()
    .trim()
    .min(4)
    .max(220)
    .describe("Exact 10–18 word line spoken by the left-panel talking head."),
})

/** Inferred TypeScript type for `generateVideoSheetInputSchema`. */
export type GenerateVideoSheetInput = z.infer<
  typeof generateVideoSheetInputSchema
>

/** Schema for `POST /api/video-sheets` request body. */
export const videoSheetRequestSchema = z.object({
  agentProvider: agentProviderFieldSchema,
  durationSeconds: z
    .number()
    .int()
    .min(8)
    .max(15)
    .optional()
    .default(VIDEO_SHEET_DURATION_SECONDS),
  label: z
    .string()
    .trim()
    .min(1)
    .max(EXTRA_CHARACTER_LABEL_MAX_LENGTH)
    .describe("Character display name."),
  resolution: burstResolutionFieldSchema,
  sheetImageUrl: mediaRefFieldSchema.describe(
    "Local /generated/ URL or base64 data URI of the 16:9 character image sheet."
  ),
  signatureNotes: z
    .string()
    .max(PERFORMANCE_NOTES_MAX_LENGTH)
    .optional()
    .describe(
      "Optional signature moves, expressions, or character demeanor notes."
    ),
  slot: z.number().int().min(1).max(MAX_CAST_SIZE),
  steeringNotes: z.string().max(STEERING_NOTES_MAX_LENGTH).optional(),
  threadId: threadIdFieldSchema,
  transformation: z.string().max(1_000).optional(),
  videoModel: videoModelFieldSchema,
  mediaProvider: mediaProviderFieldSchema,
  voiceAccent: z
    .string()
    .trim()
    .max(VOICE_ACCENT_MAX_LENGTH)
    .optional()
    .describe("Optional voice accent override for the person in the video sheet."),
  voiceAudioUrl: z
    .string()
    .startsWith("/generated/")
    .max(MAX_DATA_URI_LENGTH)
    .describe("Public /generated/ MP3 of the character's voice."),
  voicePersonaDescription: z.string().max(400).optional(),
  voicePersonaTitle: z.string().max(80).optional(),
  voiceSampleLine: z.string().max(260).optional(),
  wardrobe: z.string().max(1_000).optional(),
})

/** Schema for `PUT /api/video-sheets` (re-rendering a character video sheet from an existing prompt). */
export const regenerateVideoSheetRequestSchema = z.object({
  durationSeconds: z
    .number()
    .int()
    .min(8)
    .max(15)
    .optional()
    .default(VIDEO_SHEET_DURATION_SECONDS),
  label: z.string().trim().min(1).max(EXTRA_CHARACTER_LABEL_MAX_LENGTH),
  resolution: burstResolutionFieldSchema,
  sheetImageUrl: mediaRefFieldSchema,
  slot: z.number().int().min(1).max(MAX_CAST_SIZE),
  threadId: threadIdFieldSchema,
  videoModel: videoModelFieldSchema,
  mediaProvider: mediaProviderFieldSchema,
  videoSheet: generateVideoSheetInputSchema,
  voiceAccent: z
    .string()
    .trim()
    .max(VOICE_ACCENT_MAX_LENGTH)
    .optional()
    .describe("Optional voice accent override for the person in the video sheet."),
  voiceAudioUrl: z.string().startsWith("/generated/").max(MAX_DATA_URI_LENGTH),
})

/** Schema for completing one 480p Character Video Sheet draft at 1080p (`POST /api/video-sheets/upscale`). */
export const upscaleVideoSheetRequestSchema = z.object({
  draftId: z
    .string()
    .min(1)
    .max(4096)
    .describe("fal.ai draft_id returned when the video sheet draft rendered."),
  draftModelId: z
    .enum(
      Object.keys(DIRECTOR_DRAFT_COMPLETE_MODEL_IDS) as [
        DirectorDraftModelId,
        ...DirectorDraftModelId[],
      ]
    )
    .describe("fal.ai endpoint that rendered the video sheet draft."),
  slot: z.number().int().min(1).max(MAX_CAST_SIZE),
  threadId: threadIdFieldSchema,
})
