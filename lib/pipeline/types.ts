/** Identifier for one of the three 5-second Seedance 2.5 bursts. */
export type BurstId = "A" | "B" | "C"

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

/** Input item describing one of the three 5-second burst videos requested by the agent. */
export interface BurstVideoInputItem {
  /** Burst letter (`A` through `C`). */
  burstId: BurstId
  /** Primary camera grammar axis explored in this burst. */
  grammar: string
  /** Full Seedance 2.5 multi-cut or continuous prompt with `@Image 1+` anchors. */
  prompt: string
  /** Display title for the burst monitor card. */
  title: string
}

/** Output item returned for one of the three 5-second burst videos. */
export interface BurstVideoResultItem extends BurstVideoInputItem {
  /** Clip duration in seconds (always 5). */
  durationSeconds: number
  /** Error message if generation failed for this burst. */
  error?: string
  /** Epoch milliseconds when generation of this clip started (client-side). */
  startedAt?: number
  /** Lifecycle status of this burst clip. */
  status: AssetStatus
  /** Public or data-URI video URL for playback. */
  videoUrl?: string
}

/** A single still selected from a burst clip by the Frame Selects Editor. */
export interface BurstFrameSelect {
  /** Short slate line describing the shot. */
  caption: string
  /** Public `/generated/...` URL of the persisted JPEG still. */
  imageUrl: string
  /** Approximate source timestamp in seconds within the 5-second clip. */
  timestampSeconds: number
}

/** Frame Selects Editor result (or in-flight state) for one burst clip. */
export interface BurstFrameSet {
  /** Burst letter (`A` through `C`). */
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
  /** Ordered array of three 5-second burst video results (`A` through `C`). */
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

/** User-uploaded prop reference sheet shown as a node in the `Props` canvas group. */
export interface PropSheet {
  /** Original filename of the uploaded image. */
  fileName: string
  /** Stable client-generated identifier. */
  id: string
  /** Local `/generated/...` URL or data URI of the uploaded prop sheet. */
  imageUrl: string
  /** True when the prop should be passed to the Burst Shooting Director. */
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
}

/** Reference to an included prop sheet passed to the Burst Shooting Director. */
export interface BurstPropSheetRef {
  /** Public URL or data URI of the prop sheet image. */
  imageUrl: string
  /** Short display name describing the prop. */
  label: string
}

/** Exact inputs used for a burst run, retained so single bursts can be regenerated. */
export interface BurstRunInputs {
  /** Ordered character sheets (`@Image 2..N`). */
  characterSheets: BurstCharacterSheetRef[]
  /** Ordered included prop sheets (`@Image N+1..`), appended after the character sheets. */
  propSheets?: BurstPropSheetRef[]
  /** Optional scene brief. */
  sceneBrief?: string
  /** Scene Visual Still (`@Image 1`). */
  sceneStillImage: string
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

/** A Step 07 still the user selected as a Director reference. */
export interface DirectorFrameRef {
  /** Burst the still was pulled from. */
  burstId: BurstId
  /** Slate caption written by the Frame Selects Editor. */
  caption: string
  /** Public `/generated/...` URL of the persisted JPEG still. */
  imageUrl: string
  /** Approximate source timestamp in seconds within the 5-second burst clip. */
  timestampSeconds: number
}

/** Input item describing one of the two Epic Director videos (continuous shot or multi-shot cut). */
export interface DirectorVideoInputItem {
  /** Full paste-ready Seedance 2.5 sheet (16 headings) with `@Image` references and timed action. */
  prompt: string
  /** Compact beat list (time, event, placement, end state) plus the landing frame and Maintain Consistency. */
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
  /** Public `/generated/...` URL of the 480p draft MP4. */
  videoUrl?: string
}

/** Complete output returned by the Epic Director agent. */
export interface DirectorVideosBatchOutput {
  /** Ordered array of the two generated draft videos (continuous, then multi-shot). */
  videos: DirectorVideoResultItem[]
}

/** Exact inputs used for a Director run, retained so single drafts can be regenerated. */
export interface DirectorRunInputs {
  /** Optional concept brief. */
  brief?: string
  /** Ordered character sheets (`@Image 1..N`). */
  characterSheets: BurstCharacterSheetRef[]
  /** Setpiece duration in seconds. */
  durationSeconds: number
  /** Ordered selected stills (`@Image N+1..`), appended after the character sheets. */
  frames: DirectorFrameRef[]
}

/** Progressive client-side state of an Epic Director run. */
export interface DirectorRun {
  /** Run-level error message when `status` is `"error"`. */
  error?: string
  /** Inputs used for this run (sheets, stills, brief, duration). */
  inputs?: DirectorRunInputs
  /** Latest human-readable progress message from the server. */
  message?: string
  /** Epoch milliseconds when this run started. */
  startedAt?: number
  /** Run lifecycle status. */
  status: RunStatus
  /** Ordered draft videos (empty until the agent submits its plan). */
  videos: DirectorVideoResultItem[]
}

/** Input payload for generating a Three-Panel Body Composite character sheet. */
export interface CharacterSheetInput {
  /** Canonical name (`Character 01` through `Character 10`), or an additional character's own name. */
  label: string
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
}

/** Result returned when a Three-Panel Body Composite character sheet finishes. */
export interface CharacterSheetResult {
  /** Canonical name (`Character 01` through `Character 10`), or an additional character's own name. */
  label: string
  /** Exact prompt sent to GPT Image 2.6 Sunburst. */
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
  /** Lifecycle status of the background Sunburst generation request. */
  status: "error" | "idle" | "pending" | "ready"
  /** 1-based cast slot: `1` to `10` for casting variants, `11` to `15` for additional characters. */
  variantNumber: number
}

/** Input specification for a single face variant designed by the Casting Director agent. */
export interface FaceVariantInputItem {
  /** Canonical name assigned from `variantNumber`, never invented by the agent. */
  label: string
  /** Complete copy-ready Seedream 5.0 Pro image generation prompt. */
  prompt: string
  /** Physical transformation summary (hair, facial hair, grooming, age/weight shift, skin). */
  transformation: string
  /** 1-based variant number (`1` through `10`). */
  variantNumber: number
  /** Period/world-consistent wardrobe and collar framing. */
  wardrobe: string
}

/** Result item for a single generated Seedream 5.0 Pro face variant. */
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
  /** 1-line summary of the shared world, era, and photographic treatment. */
  coherenceNote: string
  /** Exact verbatim identity anchor block embedded into all 10 variant prompts. */
  identityAnchor: string
  /** 1-line forensic read of the uploaded selfie's skull, eyes, nose, and lighting. */
  referenceRead: string
  /** Ordered array of 10 generated character variants. */
  variants: FaceVariantResultItem[]
}

/** Progressive client-side state of a Face Variation Casting Director run. */
export interface CastingRun {
  /** 1-line summary of the shared world, era, and photographic treatment. */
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
  /** Latest human-readable progress message from the server. */
  message?: string
  /** 1-line forensic read of the uploaded selfie. */
  referenceRead?: string
  /** Epoch milliseconds when this run started. */
  startedAt?: number
  /** Run lifecycle status. */
  status: RunStatus
  /** Ordered variants (empty until the agent submits its plan). */
  variants: FaceVariantResultItem[]
}
