import type {
  BurstVideoResolution,
  CastingVividness,
  DirectorTechniqueId,
  ImageModelId,
  PREVIZ_SET_KINDS,
  VideoModelId,
} from "./constants"

/** Identifier for one of the burst methods (`A`–`F` are 5-second camera grammars; `G` is the 30-second Scene Digest). */
export type BurstId = "A" | "B" | "C" | "D" | "E" | "F" | "G"

/** Lifecycle status of a single generated asset (portrait, sheet, or video). */
export type AssetStatus = "error" | "generating" | "ready"

/**
 * Lifecycle status of a multi-asset agent run.
 * - `waiting`: blocked on upstream dependencies (e.g. character sheets).
 * - `directing`: the agent is planning prompts (before the generation tool is called).
 * - `generating`: the generation tool is running; per-asset results stream in.
 */
export type RunStatus =
  "directing" | "done" | "error" | "generating" | "waiting"

/** Input item describing one of the burst videos requested by the agent. */
export interface BurstVideoInputItem {
  /** Burst letter (`A` through `G`). */
  burstId: BurstId
  /** Primary camera grammar axis explored in this burst (or `"Scene Digest"` for `G`). */
  grammar: string
  /** Full video prompt with `@Image 1+` anchors. */
  prompt: string
  /** Display title for the burst monitor card. */
  title: string
}

/** Output item returned for one of the burst videos. */
export interface BurstVideoResultItem extends BurstVideoInputItem {
  /** fal.ai `draft_id` used to complete a 480p draft clip at 1080p. Present only on 480p draft clips. */
  draftId?: string
  /** fal.ai endpoint that rendered the 480p draft; its region decides which completion endpoint accepts `draftId`. */
  draftModelId?: string
  /** Clip duration in seconds (`5` for `A`–`F`, `30` for `G` Scene Digest). */
  durationSeconds: number
  /** Error message if generation failed for this burst. */
  error?: string
  /** Output resolution rendered for this clip (`480p`, `720p`, `1080p`, or `4k`). */
  resolution?: BurstVideoResolution
  /** Epoch milliseconds when generation of this clip started (client-side). */
  startedAt?: number
  /** Lifecycle status of this burst clip. */
  status: AssetStatus
  /** Public `/generated/...` URL of the 1080p MP4 completed from a 480p draft. */
  upscaledVideoUrl?: string
  /** Error message if completing the 480p draft at 1080p failed. */
  upscaleError?: string
  /** Epoch milliseconds when the 1080p completion started (client-side). */
  upscaleStartedAt?: number
  /** Lifecycle status of the 1080p completion; unset until the user requests it. */
  upscaleStatus?: AssetStatus
  /** Video model that rendered this clip. Defaults to Seedance 2.6 when omitted. */
  videoModel?: VideoModelId
  /** Public or data-URI video URL for playback. */
  videoUrl?: string
}

/** A single still selected from a burst clip by the Frame Selects Editor. */
export interface BurstFrameSelect {
  /** Short slate line describing the shot. */
  caption: string
  /** Public `/generated/...` URL of the persisted JPEG still. */
  imageUrl: string
  /** Approximate source timestamp in seconds within the burst clip. */
  timestampSeconds: number
}

/** Frame Selects Editor result (or in-flight state) for one burst clip. */
export interface BurstFrameSet {
  /** Burst letter (`A` through `G`). */
  burstId: BurstId
  /** Error message if selection failed. */
  error?: string
  /** Ordered selects, one per distinct cut, chronological. */
  frames: BurstFrameSelect[]
  /** Burst `videoUrl` the frames were pulled from; guards against stale results. */
  sourceVideoUrl: string
  /** Lifecycle status of this selection pass. */
  status: AssetStatus
}

/** Complete output returned by the Burst Shooting Director agent. */
export interface BurstVideosBatchOutput {
  /** Ordered array of requested burst video results (`A` through `G`). */
  bursts: BurstVideoResultItem[]
}

/** Reference to a generated character sheet passed to the Burst Shooting Director. */
export interface BurstCharacterSheetRef {
  /** Canonical name (`Character 01` through `Character 10`), or an additional character's own name. */
  label: string
  /** Public URL or data URI of the 16:9 Three-Panel Body Composite. */
  sheetImageUrl: string
  /** 1-based cast slot: `1`–`10` for the main character's variants, `11`–`15` for additional characters. */
  variantNumber: number
}

/** A character sheet reference with the character's voice and optional video sheet, as the Epic Director receives it. */
export interface DirectorCastRef extends BurstCharacterSheetRef {
  /** Optional signature moves / performance notes describing expressions, voice beats, or physical moves. */
  signatureNotes?: string
  /** Public `/generated/...` MP4 of the character's video sheet, bound as `@Video` when supported. */
  videoSheetUrl?: string
  /** Optional voice accent override adjusted in Step 05 · Video Sheets. */
  voiceAccent?: string
  /** Public `/generated/...` MP3 of the character's voice; the Director binds it to the sheet. */
  voiceAudioUrl?: string
}

/** A user-uploaded or Seed Audio 1.5 designed voice that represents a character in Video Sheets and Epic Director renders. */
export interface CharacterVoice {
  /** Public `/generated/...` URL of the active mono MP3 (original or enhanced). */
  audioUrl: string
  /** Length of the stored MP3 in seconds. */
  durationSeconds: number
  /** Public `/generated/...` URL of the VEED Clean Audio + ffmpeg enhanced MP3, once generated. */
  enhancedAudioUrl?: string
  /** Original filename of the uploaded audio, or synthesized label for generated voices. */
  fileName: string
  /** Public `/generated/...` URL of the un-enhanced uploaded MP3, preserved for Original ↔ Enhanced toggling. */
  originalAudioUrl?: string
  /** Person-behind-the-voice description when invented by Voice Design. */
  personaDescription?: string
  /** Short persona title (e.g. "Calm & Dryly Witty") when invented by Voice Design. */
  personaTitle?: string
  /** Origin of this voice (`"uploaded"` when omitted for older threads). */
  source?: "generated" | "uploaded"
}

/** Option slot for a 3-way Seed Audio 1.5 voice audition. */
export type VoiceOptionId = "A" | "B" | "C"

/** Input specification for one designed character voice option authored by the Voice Designer agent. */
export interface VoiceDesignOptionInput {
  /** Option letter (`A`, `B`, or `C`). */
  optionId: VoiceOptionId
  /** 1–2 sentence description of the person behind the voice (temperament, wit, posture, inner life). */
  personaDescription: string
  /** Spoken audition line (12–22 words) tailored to this character. */
  sampleLine: string
  /** Complete Seed Audio 1.5 prompt embedding `sampleLine` verbatim with dry studio recording lock. */
  seedAudioPrompt: string
  /** Evocative 2–4 word persona label (e.g. "Calm & Dryly Witty"). */
  title: string
}

/** Output state for one Seed Audio 1.5 voice audition option. */
export interface VoiceDesignOption extends VoiceDesignOptionInput {
  /** Public `/generated/...` URL of the persisted MP3 audition clip. */
  audioUrl?: string
  /** Measured length of the stored MP3 in seconds. */
  durationSeconds?: number
  /** Error message if synthesis failed for this option. */
  error?: string
  /** Epoch milliseconds when synthesis started (client-side). */
  startedAt?: number
  /** Lifecycle status of this audition option. */
  status: AssetStatus
}

/** Complete output returned by the Voice Designer agent. */
export interface VoiceDesignBatchOutput {
  /** 1-line forensic visual read of the character sheet. */
  characterRead: string
  /** Ordered array of 3 synthesized voice audition options (`A`, `B`, `C`). */
  options: VoiceDesignOption[]
}

/** Progressive client-side & persisted state of one cast slot's Seed Audio 1.5 voice audition. */
export interface CharacterVoiceAudition {
  /** 1-line visual read of the character from the Voice Designer agent. */
  characterRead?: string
  /** Optional user direction or performance notes used for this audition pass. */
  directionNote?: string
  /** Run-level error message when `status` is `"error"`. */
  error?: string
  /** Latest human-readable progress message while directing/generating. */
  message?: string
  /** Ordered voice audition options (`A`, `B`, `C`). */
  options: VoiceDesignOption[]
  /** Option ID the user picked from this audition set, if any. */
  selectedOptionId?: VoiceOptionId
  /** Epoch milliseconds when this audition run started. */
  startedAt?: number
  /** Run lifecycle status. */
  status: RunStatus
  /** Optional requested voice accent used for this audition pass. */
  voiceAccent?: string
}

/** Planned video sheet specification produced by the Video Sheet Director agent. */
export interface VideoSheetInputItem {
  /** Complete paste-ready 10-second split-screen video sheet prompt (left: talking close-up; right: simultaneous silent full-body turnaround & signature move). */
  prompt: string
  /** 1-line summary of the expressions and signature move choreographed in the clip. */
  signatureMoveSummary: string
  /** Exact 10–18 word line spoken by the left-panel talking head. */
  spokenLine: string
}

/** Settled result returned when generating one Character Video Sheet. */
export interface VideoSheetResultItem extends VideoSheetInputItem {
  /** fal.ai `draft_id` when rendered in 480p draft mode, for 1080p completion. */
  draftId?: string
  /** fal.ai endpoint that produced `draftId`. */
  draftModelId?: string
  /** Clip duration in seconds (default 10). */
  durationSeconds: number
  /** Error message if video sheet rendering failed. */
  error?: string
  /** Output resolution rendered for this video sheet. */
  resolution?: BurstVideoResolution
  /** Lifecycle status of the video sheet render. */
  status: AssetStatus
  /** Cast slot (`1`–`21`). */
  variantNumber: number
  /** Video model that rendered this clip. */
  videoModel?: VideoModelId
  /** Public `/generated/...` URL of the persisted MP4. */
  videoUrl?: string
}

/** Persisted client-side state for one cast slot's Step 04 Character Video Sheet. */
export interface CharacterVideoSheet {
  /** fal.ai `draft_id` when rendered at 480p Draft, for 1080p completion. */
  draftId?: string
  /** fal.ai endpoint that rendered the 480p draft. */
  draftModelId?: string
  /** Clip duration in seconds (default 10). */
  durationSeconds: number
  /** Error message if directing or rendering failed. */
  error?: string
  /** Character display label at generation time. */
  label: string
  /** Latest human-readable progress message while directing/generating. */
  message?: string
  /** Exact video prompt authored by the Video Sheet Director. */
  prompt?: string
  /** Output resolution rendered for this clip. */
  resolution?: BurstVideoResolution
  /** 1-line summary of the choreographed expressions and signature move. */
  signatureMoveSummary?: string
  /** Optional user-entered signature moves & character notes used for this render. */
  signatureNotes?: string
  /** Exact 10–18 word line spoken by the left-panel talking head. */
  spokenLine?: string
  /** Source character sheet imageUrl this video sheet was built from (detects stale sheet). */
  sourceSheetImageUrl?: string
  /** Source voice accent override baked into this video sheet (detects accent change). */
  sourceVoiceAccent?: string
  /** Source character voice audioUrl baked into this video sheet (detects voice change). */
  sourceVoiceAudioUrl?: string
  /** Epoch milliseconds when this video sheet run started. */
  startedAt?: number
  /** Run lifecycle (`directing` -> `generating` -> `done` | `error`). */
  status: RunStatus
  /** Public `/generated/...` URL of the 1080p MP4 completed from a 480p draft. */
  upscaledVideoUrl?: string
  /** Error message if completing the 480p draft at 1080p failed. */
  upscaleError?: string
  /** Epoch milliseconds when 1080p completion started. */
  upscaleStartedAt?: number
  /** Lifecycle status of 1080p completion; unset until requested. */
  upscaleStatus?: AssetStatus
  /** True when this finished video sheet should be passed to Step 11 Director as a `@Video` reference. */
  useInDirector: boolean
  /** 1-based cast slot (`1`–`21`). */
  variantNumber: number
  /** Video model that rendered this clip. */
  videoModel?: VideoModelId
  /** Public `/generated/...` URL of the rendered MP4 video sheet. */
  videoUrl?: string
}

/** User-uploaded prop reference sheet shown as a node in the `02 · Props` canvas group. */
export interface PropSheet {
  /** Original filename of the uploaded image. */
  fileName: string
  /** Stable client-generated identifier. */
  id: string
  /** Local `/generated/...` URL or data URI of the uploaded prop sheet. */
  imageUrl: string
  /** True when the prop should be included in Casting, Character Sheets, Previz, and Bursts. */
  isIncluded: boolean
  /** Short display name describing the prop (e.g. "Brass pocket watch"). */
  label: string
}

/**
 * An additional character uploaded beside the main character. It skips
 * casting: its character sheet is generated straight from this photo, and it
 * joins the cast for Bursts and Director under its own name.
 */
export interface ExtraCharacter {
  /** Original filename of the uploaded portrait. */
  fileName: string
  /** Stable client-generated identifier. */
  id: string
  /** Local `/generated/...` URL or data URI of the uploaded portrait. */
  imageUrl: string
  /** Name the character goes by in prompts. May be empty while the user is typing. */
  label: string
  /** Reserved cast slot (`11`–`15`) keying this character's sheet record and query. */
  slot: number
  /** Optional clothing/wardrobe reference image URLs or data URIs for this character. */
  wardrobeImages?: string[]
  /** Optional text notes describing the wardrobe this character should wear. */
  wardrobeNotes?: string
}

/**
 * A user-uploaded character sheet added directly in Step 03 · Sheets.
 * Skips Step 01 · Reference and Step 02 · Casting completely and joins the
 * cast immediately as a ready sheet for Previz, Bursts, and Director.
 */
export interface UploadedCharacterSheet {
  /** Original filename of the uploaded sheet image. */
  fileName: string
  /** Stable client-generated identifier. */
  id: string
  /** Editable character name passed to prompts. May be empty while the user is typing. */
  label: string
  /** Local `/generated/...` URL or data URI of the uploaded character sheet. */
  sheetImageUrl: string
  /** Reserved cast slot (`16`–`21`) keying this character's sheet state and voice. */
  slot: number
}

/** A point or vector in the previz world, in metres. `x` is right, `y` is up, `z` is toward the viewer. */
export interface PrevizVec3 {
  x: number
  y: number
  z: number
}

/** A previz camera: where it stands, what it looks at, and its vertical field of view in degrees. */
export interface PrevizCamera {
  fov: number
  position: PrevizVec3
  target: PrevizVec3
}

/** Where one character or prop stands. `yaw` is degrees about the vertical axis; `0` faces the viewer (+z). */
export interface PrevizPlacement {
  /** `char-<castSlot>` or `prop-<propId>`. */
  assetId: string
  /** Real-world height in metres of the figure, or the largest dimension of the prop. */
  height: number
  /** How the person is blocked. The mesh itself always stands. Defaults to standing. */
  pose?: PrevizPose
  x: number
  yaw: number
  z: number
}

/** A posture a person is blocked in. */
export type PrevizPose = "sitting" | "standing"

/** A person the scene calls for who is not in the cast, shown as a mannequin. */
export interface PrevizExtra {
  /** CSS hex colour of the clothes. */
  color?: string
  /** Real-world standing height in metres. */
  height: number
  /** `extra-<n>`. */
  id: string
  label: string
  pose: PrevizPose
  x: number
  yaw: number
  z: number
}

/** What a set piece looks like in the viewer. */
export type PrevizSetKind = (typeof PREVIZ_SET_KINDS)[number]

/** A labelled piece of set (wall, door, chair, table) standing in for part of the room. */
export interface PrevizSetPiece {
  /** CSS hex colour, e.g. `#8a7f72`. */
  color?: string
  depth: number
  /** Metres between the floor and the piece's base, for things mounted on a wall. */
  elevation?: number
  height: number
  id: string
  kind: PrevizSetKind
  label: string
  width: number
  x: number
  yaw: number
  z: number
}

/** The layout the Previz Layout Artist hands back. */
export interface PrevizLayout {
  camera: PrevizCamera
  /** People who are not in the cast. Absent in layouts saved before extras existed. */
  extras?: PrevizExtra[]
  floorDepth: number
  floorWidth: number
  placements: PrevizPlacement[]
  setPieces: PrevizSetPiece[]
}

/**
 * Where an object stands in the previz world. Position is in metres, rotation
 * in degrees applied yaw first (Y, then X, then Z), and scale multiplies the
 * size the layout gave the object (`1` is as laid out).
 */
export interface PrevizTransform {
  position: PrevizVec3
  rotation: PrevizVec3
  scale: PrevizVec3
}

/** A user override of one object's transform, kept apart from the agent's layout so it can be reset. */
export type PrevizEdit = PrevizTransform

/** One character or prop that needs a 3D mesh. */
export interface PrevizAsset {
  /** `char-<castSlot>` or `prop-<propId>`. */
  id: string
  error?: string
  kind: "character" | "prop"
  label: string
  /** Local `/generated/...` GLB, once built. */
  modelUrl?: string
  /** Character sheet or prop image the mesh was built from. A change invalidates the mesh. */
  sourceImageUrl: string
  startedAt?: number
  /** `pending` means no mesh was requested (basic shapes are drawn instead). */
  status: AssetStatus | "pending"
}

/** Persisted state of the `06 · Previz` step. */
export interface PrevizState {
  /** Copies of layout set pieces the user duplicated. Their ids start with `set-copy-`. */
  addedSetPieces: PrevizSetPiece[]
  assets: PrevizAsset[]
  /** The view the Burst Shooting Director's blocking frame is rendered from. */
  blockingCamera: PrevizCamera | null
  edits: Record<string, PrevizEdit>
  error?: string
  /** Set pieces the user hid. They are not drawn, in the viewer or the blocking frame. */
  hiddenIds: string[]
  layout: PrevizLayout | null
  /** Layout set pieces the user deleted. */
  removedIds: string[]
  /** `generating` covers the layout pass and the mesh builds. */
  status: "done" | "error" | "generating" | "idle"
  /** Revision identity of the world rendered into `snapshotUrl`, if it is current. */
  snapshotKey?: string
  /** Local `/generated/...` JPEG of the blocking frame. */
  snapshotUrl?: string
  /** True when the blocking frame is sent to Bursts as an extra reference. */
  useInBursts: boolean
}

/** A character or prop the previz layout agent places. */
export interface PrevizLayoutSubject {
  assetId: string
  label: string
  /** Character sheet or prop image URL. */
  imageUrl: string
}

/** Reference to an included prop sheet passed to Casting, Character Sheets, and Bursts. */
export interface PropSheetRef {
  /** Public URL or data URI of the prop sheet image. */
  imageUrl: string
  /** Short display name describing the prop. */
  label: string
}

/** Reference to an included prop sheet passed to the Burst Shooting Director. */
export type BurstPropSheetRef = PropSheetRef

/** Exact inputs used for a burst run, retained so single bursts can be regenerated. */
export interface BurstRunInputs {
  /** Ordered burst methods requested for this run (`A`–`G`). */
  burstIds?: BurstId[]
  /** Optional Camera Report look line used for Scene Digest visual style when no moodboard style blend is set. */
  cameraLookLine?: string
  /** Ordered character sheets (`@Image 2..N`, or `@Image1..` in Burst G Scene Digest). */
  characterSheets: BurstCharacterSheetRef[]
  /** Ordered included prop sheets, appended after the character/scene references. */
  propSheets?: BurstPropSheetRef[]
  /** Previz blocking frame, appended after the prop sheets when the user turned it on. */
  previzImage?: string
  /** Output resolution requested for this run (`480p`, `720p`, `1080p`, or `4k`). */
  resolution?: BurstVideoResolution
  /** Optional scene brief or full verbatim screenplay scene for Burst G. */
  sceneBrief?: string
  /** Optional user look note (up to 600 chars) injected as `DIRECTOR NOTES:` in Burst G Scene Digest. */
  sceneDirectorNotes?: string
  /** Primary Scene Visual Still (`@Image 1`, mirrors `sceneStillImages[0]`). Optional when shooting Burst G only. */
  sceneStillImage?: string
  /** Ordered scene reference images (`@Image 1..M`); length > 1 indicates mood board mode. */
  sceneStillImages?: string[]
  /** Optional blended visual style description synthesized from a multi-image mood board. */
  sceneStyleBlend?: string
  /** Video model requested for this run. */
  videoModel?: VideoModelId
}

/** Progressive client-side state of a Burst Shooting Director run. */
export interface BurstRun {
  /** Ordered burst clips (empty until the agent submits its plan). */
  bursts: BurstVideoResultItem[]
  /** Run-level error message when `status` is `"error"`. */
  error?: string
  /** Inputs used for this run (scene still, sheets, brief). */
  inputs?: BurstRunInputs
  /** Latest human-readable progress message from the server. */
  message?: string
  /** Frame Selects Editor results keyed by burst letter. */
  selects?: Partial<Record<BurstId, BurstFrameSet>>
  /** Epoch milliseconds when this run started. */
  startedAt?: number
  /** Run lifecycle status. */
  status: RunStatus
}

/** 1-based slot of an Epic Director video: `1` is the continuous shot, `2` is the multi-shot cut. */
export type DirectorVariationNumber = 1 | 2

/** A Step 08 still the user selected as a Director reference. */
export interface DirectorFrameRef {
  /** Burst the still was pulled from. */
  burstId: BurstId
  /** Slate caption written by the Frame Selects Editor. */
  caption: string
  /** Public `/generated/...` URL of the persisted JPEG still. */
  imageUrl: string
  /** Approximate source timestamp in seconds within the burst clip. */
  timestampSeconds: number
}

/** Input item describing one of the two Epic Director videos (continuous shot or multi-shot cut). */
export interface DirectorVideoInputItem {
  /** Full paste-ready video prompt (Scene Director Seedance 16-slot spine or Scene Director Muse 8-section structure) with `@Image` references and timed action. */
  prompt: string
  /** Compact beat list (time, event, placement, end state) plus the Landing frame and Maintain consistency lines. */
  stageArchitecture: string
  /** Label naming the shot type: continuous take or multi-shot cut, plus its camera path. */
  styleLabel: string
  /** Slot (`1`–`2`), assigned by the studio from the agent's output order. */
  variationNumber: DirectorVariationNumber
}

/** Output item returned for one of the two Epic Director draft videos. */
export interface DirectorVideoResultItem extends DirectorVideoInputItem {
  /** fal.ai `draft_id` used to complete this draft at 1080p. Absent on drafts rendered before upscaling existed. */
  draftId?: string
  /** fal.ai endpoint that rendered the draft; its region decides which completion endpoint accepts `draftId`. */
  draftModelId?: string
  /** Clip duration in seconds (`15`, `20`, or `30`). */
  durationSeconds: number
  /** Error message if generation failed for this variation. */
  error?: string
  /** Public URL of the saved fal request JSON, set when the run only wrote prompts. */
  promptJsonUrl?: string
  /** Public URL of the saved prompt TXT, set when the run only wrote prompts. */
  promptTxtUrl?: string
  /** Output resolution rendered for this clip (`1080p` direct on Seedance 2.6/HappyWan, `720p` direct on Muse Video 2, `480p` draft on Kling 4.5). */
  resolution?: BurstVideoResolution
  /** Epoch milliseconds when generation of this clip started (client-side). */
  startedAt?: number
  /** Lifecycle status of this draft. */
  status: AssetStatus
  /** Public `/generated/...` URL of the 1080p MP4 completed from this draft. */
  upscaledVideoUrl?: string
  /** Error message if completing the draft at 1080p failed. */
  upscaleError?: string
  /** Epoch milliseconds when the 1080p completion started (client-side). */
  upscaleStartedAt?: number
  /** Lifecycle status of the 1080p completion; unset until the user requests it. */
  upscaleStatus?: AssetStatus
  /** Video model that rendered this clip. Defaults to Seedance 2.6 when omitted. */
  videoModel?: VideoModelId
  /** Public `/generated/...` URL of the rendered MP4. */
  videoUrl?: string
}

/** Complete output returned by the Epic Director agent. */
export interface DirectorVideosBatchOutput {
  /** Ordered array of the two generated draft videos (continuous, then multi-shot). */
  videos: DirectorVideoResultItem[]
}

/** Complete output returned by the Shot List Planner agent. */
export interface ShotListDraft {
  /** Ordered shots, 3 to 5, summing to the target duration. */
  shots: ShotListItem[]
}

/**
 * Technical Camera Report the Scene Camera Analyst reads from the uploaded
 * scene still. Every field except `confidence` is a short factual phrase.
 */
export interface SceneCameraReport {
  /** Estimated aperture, e.g. `f/2.0` or `T2.8`. */
  aperture: string
  /** Camera body, or the class of camera when the evidence cannot name one. */
  cameraBody: string
  /** Film or digital, and the gate or sensor size. */
  captureFormat: string
  /** Extracted 4-part Independent Color System (primary, secondary, shadow, highlight colors) from the scene still. */
  colorPalette: string
  /** How well the image supports the report as a whole. */
  confidence: "high" | "low" | "medium"
  /** Film stock, or the sensor family for digital capture. */
  filmStockOrSensor: string
  /** Estimated focal length in millimetres, or a range for a zoom. */
  focalLength: string
  /** Fine organic grain, highlight diffusion/halation, slight optical aberrations, and the print or grade. */
  grainAndPrint: string
  /** Rated ISO, with any push or pull. */
  iso: string
  /** Lens family, prime or zoom, any optical diffusion filtration, and its visible optical character. */
  lenses: string
  /** Studio or location, light source, direction, hardness, and colour temperature. */
  lightingConditions: string
  /** Paste-ready "Shot on ..." paragraph (camera setup, visible optical effects, and extracted 4-part color palette) for the Epic Director. */
  lookLine: string
  /** Estimated shutter speed, with the angle (e.g. 180 degree at 24fps) when useful. */
  shutter: string
  /** Contrast, shadow depth, soft highlight roll-off, localized natural overexposure, restrained sharpness, and colour. */
  tonalCharacter: string
}

/** Per-image visual contribution identified by the Scene Mood Board Analyst. */
export interface SceneMoodBoardContribution {
  /** Concise note explaining what visual elements this reference contributes to the blend. */
  contribution: string
  /** 1-based index of the uploaded mood board image (`1`..`MAX_SCENE_IMAGES`). */
  imageIndex: number
  /** Short role label (e.g. `"Lighting"`, `"Palette"`, `"Architecture"`, `"Texture"`, `"Optics"`). */
  role: string
}

/**
 * Blended Visual Style & Camera Report produced by the Scene Mood Board Analyst
 * when 2 or more images are uploaded to Step 06 · Scene.
 */
export interface SceneMoodBoardReport extends SceneCameraReport {
  /** Per-image breakdown of how each reference contributes to the blended visual world. */
  imageContributions: SceneMoodBoardContribution[]
  /** Paste-ready blended visual style synthesis used to stage characters in a fusion of styles. */
  styleBlend: string
}

/** One shot of the Step 09 shot list. The user can edit every field. */
export interface ShotListItem {
  /** One primary physical event, naming the cast by their labels. */
  action: string
  /** Shot size, angle or height, subject placement, and move. */
  camera: string
  /** Spoken lines as `Name: line`, one per line. Empty when no one speaks. */
  dialogue: string
  /** Whole seconds the shot runs in the multi-shot cut. */
  durationSeconds: number
  /** Signature of the stills and duration the planner drafted this shot for. Absent on blank and hand-made shots. */
  autoFor?: string
  /** `imageUrl` of the selected still this shot is storyboarded from. Editor state only. */
  frameUrl?: string
  /** Stable identifier used as a React key and for reordering. */
  id: string
  /** True once the user changed this shot, which locks it against background drafting. */
  isEdited?: boolean
  /** 1-based `@Image` number of the still, resolved when the Director request is built. */
  referenceImage?: number
}

/** The slice of a Camera Report the Epic Director receives. */
export interface DirectorCameraReport {
  /** Paste-ready "Shot on ..." sentence, possibly edited by the user. */
  lookLine: string
}

/** Exact inputs used for a Director run, retained so single drafts can be regenerated. */
export interface DirectorRunInputs {
  /** Optional concept brief. */
  brief?: string
  /** Optional Camera Report read from the scene still. */
  cameraReport?: DirectorCameraReport
  /** Ordered character sheets (`@Image 1..N`). */
  characterSheets: BurstCharacterSheetRef[]
  /** Prompting technique skill used to author this run (`scene-director-seedance` or `scene-director-muse`). */
  directorTechnique?: DirectorTechniqueId
  /** Setpiece duration in seconds. */
  durationSeconds: number
  /** Ordered selected stills (`@Image N+1..`), appended after the character sheets. */
  frames: DirectorFrameRef[]
  /** Video model requested for this run. */
  videoModel?: VideoModelId
}

/** Progressive client-side state of an Epic Director run. */
export interface DirectorRun {
  /** Run-level error message when `status` is `"error"`. */
  error?: string
  /** Inputs used for this run (sheets, stills, brief, duration). */
  inputs?: DirectorRunInputs
  /** True when the run saves prompts only and renders no videos. */
  promptsOnly?: boolean
  /** Latest human-readable progress message from the server. */
  message?: string
  /** Epoch milliseconds when this run started. */
  startedAt?: number
  /** Run lifecycle status. */
  status: RunStatus
  /** Ordered draft videos (empty until the agent submits its plan). */
  videos: DirectorVideoResultItem[]
}

/**
 * A render requested from the director chat: one or two new drafts that sit in
 * their own row on the canvas beside the original run's drafts, which are Take 1.
 */
export interface DirectorTake {
  /** Epoch milliseconds when the take was created. */
  createdAt: number
  /** Stable client-generated identifier. */
  id: string
  /** Chat proposal this take was rendered from. */
  proposalId: string
  /** 1-based take number. Take 1 is the original run, so chat takes start at 2. */
  takeNumber: number
  /** Drafts of this take, only for the slots the proposal revised. */
  videos: DirectorVideoResultItem[]
}

/** One revised draft inside a chat proposal. */
export interface DirectorRevisionVideo extends DirectorVideoInputItem {
  /** One short sentence naming what changed from the draft it revises. */
  changeNote: string
}

/** Lifecycle of a chat proposal. */
export type DirectorProposalState =
  "dismissed" | "pending" | "rendered" | "rendering"

/** A revision the director proposes in chat and renders only after the user approves it. */
export interface DirectorRevisionProposal {
  /** Stable identifier, assigned by the server. */
  id: string
  /** Lifecycle of this proposal. */
  state: DirectorProposalState
  /** One or two sentences saying what the revision does. */
  summary: string
  /** Take rendered from this proposal, set once rendering starts. */
  takeId?: string
  /** The revised drafts, one or two, each for a different slot. */
  videos: DirectorRevisionVideo[]
}

/** A draft the user pointed at in a chat message. Take 1 is the original run. */
export interface DirectorChatAttachment {
  takeNumber: number
  variationNumber: DirectorVariationNumber
}

/** One message in the director chat. */
export interface DirectorChatMessage {
  /** Drafts the user attached to this message. */
  attachments?: DirectorChatAttachment[]
  /** Epoch milliseconds when the message was created. */
  createdAt: number
  /** Failure text when the reply did not finish. */
  error?: string
  /** Stable client-generated identifier. */
  id: string
  /** Revision the director proposed with this reply. */
  proposal?: DirectorRevisionProposal
  /** `note` is a studio remark shown in the thread and never sent to the director. */
  role: "assistant" | "note" | "user"
  /** Message text. */
  text: string
}

/**
 * How additional person reference images (`referenceImageUrls`) relate to
 * `variantImageUrl` when generating a 16:9 Three-Panel Body Composite sheet.
 * - `"direct"`: Skip-casting / direct-to-sheet photos — every image is an equal
 *   reference photo of the same subject (with `variantImageUrl` as default
 *   wardrobe anchor when no wardrobe override is supplied).
 * - `"supplementary"`: Casting mode — `variantImageUrl` is the chosen styled
 *   casting portrait, and `referenceImageUrls` are underlying-likeness angles
 *   of the same person that must not revert hair, wardrobe, or transformations.
 */
export type CharacterSheetReferenceMode = "direct" | "supplementary"

/** Input payload for generating a Three-Panel Body Composite character sheet. */
export interface CharacterSheetInput {
  /**
   * When true, the Portrait panel carries a lime-green facial topology
   * wireframe. Defaults to true.
   */
  facialWireframe?: boolean
  /** Image model for the sheet render. Defaults to Nano Banana 3. */
  imageModel?: ImageModelId
  /** Canonical name (`Character 01` through `Character 10`), or an additional character's own name. */
  label: string
  /** Optional attached character prop references (logos on clothing, jewelry, signature objects). */
  propSheets?: PropSheetRef[]
  /** Optional additional reference photos of the same person for stronger multi-angle likeness. */
  referenceImageUrls?: string[]
  /** How `referenceImageUrls` combine with `variantImageUrl` (defaults to `"supplementary"`). */
  referenceMode?: CharacterSheetReferenceMode
  /** Optional uploaded scene still used strictly as a lighting reference for the character sheet. */
  sceneLightingImageUrl?: string
  /** Optional blended mood board style/lighting cue when Step 06 is in mood board mode. */
  sceneLightingStyleNote?: string
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Physical facial/hair transformation notes from the casting variant. */
  transformation: string
  /** Public URL or data URI of the selected 3:4 casting variant portrait. */
  variantImageUrl: string
  /** 1-based cast slot (`1` to `15`). */
  variantNumber: number
  /** Wardrobe and collar/garment notes from the casting variant. */
  wardrobe: string
  /** Optional clothing/wardrobe reference image URLs or data URIs to dress the character in. */
  wardrobeImageUrls?: string[]
}

/** Result returned when a Three-Panel Body Composite character sheet finishes. */
export interface CharacterSheetResult {
  /** Canonical name (`Character 01` through `Character 10`), or an additional character's own name. */
  label: string
  /** Exact prompt sent to the selected image model. */
  prompt: string
  /** Public URL or data URI of the generated 16:9 Three-Panel Body Composite. */
  sheetImageUrl: string
  /** 1-based cast slot: `1` to `10` for casting variants, `11` to `15` for additional characters. */
  variantNumber: number
}

/** Client-side state entry tracking a background character sheet generation job. */
export interface CharacterSheetStateEntry {
  /** Error description when `status` is `"error"`. */
  error?: string
  /** Canonical name (`Character 01` through `Character 10`), or an additional character's own name. */
  label: string
  /** Prompt used to generate the character sheet. */
  prompt?: string
  /** Public URL or data URI of the completed 16:9 character sheet. */
  sheetImageUrl?: string
  /** Lifecycle status of the background character sheet generation request. */
  status: "error" | "idle" | "pending" | "ready"
  /** 1-based cast slot: `1` to `10` for casting variants, `11` to `15` for additional characters. */
  variantNumber: number
}

/** Input specification for a single face variant designed by the Casting Director agent. */
export interface FaceVariantInputItem {
  /** Canonical name assigned from `variantNumber`, never invented by the agent. */
  label: string
  /** Complete copy-ready image generation prompt. */
  prompt: string
  /** Physical transformation summary (hair, facial hair, grooming, age/weight shift, skin). */
  transformation: string
  /** 1-based variant number (`1` through `10`). */
  variantNumber: number
  /** Period/world-consistent wardrobe and collar framing. */
  wardrobe: string
}

/** Result item for a single generated face variant portrait. */
export interface FaceVariantResultItem extends FaceVariantInputItem {
  /** Error message if generation failed for this variant. */
  error?: string
  /** Public URL or data URI of the generated 3:4 portrait. */
  imageUrl?: string
  /** Epoch milliseconds when generation of this portrait started (client-side). */
  startedAt?: number
  /** Lifecycle status of this portrait. */
  status: AssetStatus
}

/** Complete output returned by the Face Variation Casting Director agent. */
export interface FaceVariantsBatchOutput {
  /** 1-line summary of the shared studio baseline and how the 10 looks diverge. */
  coherenceNote: string
  /** Exact verbatim identity anchor block embedded into all 10 variant prompts. */
  identityAnchor: string
  /** Exact verbatim Cinematic Studio soft cinematic lighting lock embedded into all 10 variant prompts. */
  lightLock: string
  /** 1-line forensic read of the uploaded selfie's skull, eyes, nose, and lighting. */
  referenceRead: string
  /** Ordered array of 10 generated character variants. */
  variants: FaceVariantResultItem[]
}

/** Progressive client-side state of a Face Variation Casting Director run. */
export interface CastingRun {
  /** 1-line summary of the shared studio baseline and how the 10 looks diverge. */
  coherenceNote?: string
  /** Run-level error message when `status` is `"error"`. */
  error?: string
  /** Verbatim identity anchor block. */
  identityAnchor?: string
  /**
   * True when Step 2 (Face Variation Casting Director) was skipped and this
   * run instead synthesizes a single ready Character 01 variant directly
   * from the uploaded selfie (see `DIRECT_CAST_VARIANT`).
   */
  isDirectCast?: boolean
  /** Verbatim Cinematic Studio soft cinematic lighting lock shared across the 10 portraits. */
  lightLock?: string
  /** Latest human-readable progress message from the server. */
  message?: string
  /** Optional attached character prop references used for this casting run. */
  propSheets?: PropSheetRef[]
  /** Snapshot of the uploaded reference portrait URLs of the subject used for this run (1–5 images). */
  referenceImages?: string[]
  /** 1-line forensic read of the uploaded selfie. */
  referenceRead?: string
  /** Epoch milliseconds when this run started. */
  startedAt?: number
  /** Run lifecycle status. */
  status: RunStatus
  /** Ordered variants (empty until the agent submits its plan). */
  variants: FaceVariantResultItem[]
  /** Vividness / avant-gardeness tier used for this casting run. */
  vividness?: CastingVividness
  /** Optional wardrobe reference image URLs used for this casting run. */
  wardrobeImages?: string[]
  /** Optional wardrobe text notes used for this casting run. */
  wardrobeNotes?: string
}
