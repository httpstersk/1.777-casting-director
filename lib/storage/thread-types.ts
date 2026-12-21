import type {
  BurstVideoResolution,
  CastingVividness,
  DirectorTechniqueSelection,
} from "@/lib/pipeline/constants"
import type {
  BurstId,
  BurstRun,
  CastingRun,
  CharacterSheetResult,
  CharacterVideoSheet,
  CharacterVoice,
  CharacterVoiceAudition,
  DirectorChatMessage,
  DirectorRun,
  DirectorTake,
  ExtraCharacter,
  PrevizState,
  PropSheet,
  SceneMoodBoardContribution,
  ShotListItem,
  UploadedCharacterSheet,
} from "@/lib/pipeline/types"

/** Default title assigned to a newly created casting thread. */
export const DEFAULT_THREAD_TITLE = "Untitled Casting"

/** Persisted generation thread stored in IndexedDB (`threads` object store, schema v2). */
export interface CastingThread {
  /** Output resolution (`480p`, `720p`, `1080p`, or `4k`) selected in Step 07 · Bursts. */
  burstResolution: BurstVideoResolution
  /** Progressive or completed Burst Shooting Director run (`Burst A`–`Burst F`). */
  burstRun: BurstRun | null
  /** Progressive or completed Face Variation Casting Director run (10 variants). */
  castingRun: CastingRun | null
  /** Vividness / avant-gardeness tier selected in Step 01 · Reference (`low`–`high`). */
  castingVividness: CastingVividness
  /** Editable "Shot on ..." look line the Scene Camera Analyst read from the scene still. */
  cameraLookLine: string
  /** Per-character signature moves & demeanor notes entered in Step 04 · Video Sheets, keyed by cast slot. */
  characterPerformanceNotes: Record<number, string>
  /** Completed 16:9 Three-Panel Body Composite character sheets keyed by 1-based `variantNumber`. */
  characterSheets: Record<number, CharacterSheetResult>
  /** Per-character 10s Video Sheets generated in Step 04 · Video Sheets, keyed by cast slot. */
  characterVideoSheets: Record<number, CharacterVideoSheet>
  /** Per-character voice accent overrides adjusted in Step 05 · Video Sheets, keyed by cast slot. */
  characterVoiceAccents: Record<number, string>
  /** Uploaded or Seed Audio 1.5 designed voices keyed by 1-based cast slot. */
  characterVoices: Record<number, CharacterVoice>
  /** Epoch milliseconds when this thread was first created. */
  createdAt: number
  /** Optional concept brief for the Step 10 Epic Director. */
  directorBrief: string
  /** Conversation with the Epic Director about the drafts, oldest first. */
  directorChat: DirectorChatMessage[]
  /** Setpiece duration in seconds (`15`, `20`, or `30`) for the Epic Director. */
  directorDurationSeconds: number
  /** Ordered `imageUrl`s of the Step 08 stills selected as Epic Director references. */
  directorFrameUrls: string[]
  /** Progressive or completed Epic Director run (two directed videos). */
  directorRun: DirectorRun | null
  /** Takes rendered from the director chat; `directorRun` is Take 1. */
  directorTakes: DirectorTake[]
  /** Selected prompting technique (`"auto"`, `"scene-director-seedance"`, or `"scene-director-muse"`) for Step 11 · Director. */
  directorTechnique?: DirectorTechniqueSelection
  /** Enabled burst method IDs (`A`–`F`) selected in Step 04 · Scene. */
  enabledBurstIds: BurstId[]
  /** Additional characters beside the main one; their sheets live in `characterSheets` under slots `11`–`15`. */
  extraCharacters: ExtraCharacter[]
  /** Unique thread UUID. */
  id: string
  /** The `06 · Previz` world: meshes, layout, user edits, and the blocking frame. */
  previz: PrevizState | null
  /** True when previz builds fal meshes; false draws basic shapes and skips fal. */
  previzHighFidelity: boolean
  /** Prop sheets uploaded into the `05 · Props` group. */
  propSheets: PropSheet[]
  /** Schema version (`2` for canvas-based normalized run records). */
  schemaVersion: 2
  /** Optional user-provided scene brief or full verbatim screenplay scene for Step 6. */
  sceneBrief: string
  /** Optional user look note (up to 600 chars) injected as `DIRECTOR NOTES:` in Burst G Scene Digest. */
  sceneDirectorNotes?: string
  /** Ordered scene reference image URLs or data URIs (`1` location still or `2`–`6` mood board refs; index `0` is primary). */
  sceneImages?: string[]
  /** Filename of the primary uploaded 16:9 Scene Visual Still. */
  sceneStillFileName: string | null
  /** Local `/generated/uploads/...` URL or data URI of the primary uploaded 16:9 Scene Visual Still (always mirrors `sceneImages[0]`). */
  sceneStillImage: string | null
  /** AI-synthesized or user-edited blended visual style description when Step 06 is in mood board mode (2+ images). */
  sceneStyleBlend?: string
  /** Per-image visual role breakdown returned by the Scene Mood Board Analyst. */
  sceneStyleRoles?: SceneMoodBoardContribution[]
  /** Ordered list of 1-based variant numbers selected by the user in Step 2. */
  selectedVariantNumbers: number[]
  /** Filename of the primary uploaded user selfie. */
  selfieFileName: string | null
  /** Local `/generated/uploads/...` URL or data URI of the primary uploaded user selfie (always mirrors `selfieImages[0]`). */
  selfieImage: string | null
  /** Ordered reference portrait URLs or data URIs of the same subject (`1`–`5`, index `0` is primary). */
  selfieImages?: string[]
  /** When true, newly generated Step 03 sheets inherit lighting from `sceneStillImage`. */
  sheetInheritSceneLighting?: boolean
  /** Optional 1-line creative direction or world/era steering note for Step 1. */
  steeringNotes: string
  /** Ordered Step 09 shots that drive the Epic Director's multi-shot cut. */
  shotList: ShotListItem[]
  /** Display title shown in the shadcn sidebar thread list. */
  title: string
  /** True when the user explicitly renamed the thread in the sidebar. */
  titleManuallyEdited?: boolean
  /** Epoch milliseconds when this thread was last updated. */
  updatedAt: number
  /** User-uploaded character sheets added directly in Step 03 · Sheets (slots `16`–`21`). */
  uploadedCharacterSheets: UploadedCharacterSheet[]
  /** Output resolution (`480p`, `720p`, `1080p`, or `4k`) selected in Step 04 · Video Sheets. */
  videoSheetResolution: BurstVideoResolution
  /** Seed Audio 1.5 voice audition sets (3 options per cast slot) for Step 04 · Video Sheets. */
  voiceAuditions: Record<number, CharacterVoiceAudition>
  /** Optional clothing/wardrobe reference image URLs for the main character. */
  wardrobeImages: string[]
  /** Optional text notes describing the main character's wardrobe. */
  wardrobeNotes: string
}
