/** Identifier for one of the six 5-second Seedance 2.5 bursts. */
export type BurstId = "A" | "B" | "C" | "D" | "E" | "F"

/** Input item describing one of the six 5-second burst videos requested by the agent. */
export interface BurstVideoInputItem {
  /** Burst letter (`A` through `F`). */
  burstId: BurstId
  /** Primary camera grammar axis explored in this burst. */
  grammar: string
  /** Full Seedance 2.5 multi-cut or continuous prompt with `@Image 1+` anchors. */
  prompt: string
  /** Display title for the burst monitor card. */
  title: string
}

/** Output item returned for one of the six 5-second burst videos. */
export interface BurstVideoResultItem extends BurstVideoInputItem {
  /** Clip duration in seconds (always 5). */
  durationSeconds: number
  /** Error message if generation failed for this burst. */
  error?: string
  /** Whether the video was generated and persisted successfully. */
  success: boolean
  /** Public or data-URI video URL for playback. */
  videoUrl?: string
}

/** Complete output returned by the Burst Shooting Director agent. */
export interface BurstVideosBatchOutput {
  /** Blocking diagram status (`"Blocking Diagram: skipped."`). */
  blockingDiagram: string
  /** Ordered array of six 5-second burst video results (`A` through `F`). */
  bursts: BurstVideoResultItem[]
  /** Recommended shooting run order across the six bursts. */
  runOrder: string
  /** The 1-line scene lock summarizing subject, action, lighting, and atmosphere. */
  sceneLock: string
}

/** Input payload for generating a Three-Panel Body Composite character sheet. */
export interface CharacterSheetInput {
  /** Short archetype label from the selected casting variant. */
  label: string
  /** Physical facial/hair transformation notes from the casting variant. */
  transformation: string
  /** Public URL or data URI of the selected 3:4 casting variant portrait. */
  variantImageUrl: string
  /** 1-based variant index (`1` to `10`). */
  variantNumber: number
  /** Wardrobe and collar/garment notes from the casting variant. */
  wardrobe: string
}

/** Result returned when a Three-Panel Body Composite character sheet finishes. */
export interface CharacterSheetResult {
  /** Short archetype label for the character. */
  label: string
  /** Exact prompt sent to GPT Image 2.5 Sunburst. */
  prompt: string
  /** Public URL or data URI of the generated 16:9 Three-Panel Body Composite. */
  sheetImageUrl: string
  /** 1-based variant index (`1` to `10`). */
  variantNumber: number
}

/** Client-side state entry tracking a background character sheet generation job. */
export interface CharacterSheetStateEntry {
  /** Error description when `status` is `"error"`. */
  error?: string
  /** Short archetype label from the variant. */
  label: string
  /** Prompt used to generate the character sheet. */
  prompt?: string
  /** Public URL or data URI of the completed 16:9 character sheet. */
  sheetImageUrl?: string
  /** Lifecycle status of the background Sunburst generation request. */
  status: "error" | "idle" | "pending" | "ready"
  /** 1-based variant index (`1` to `10`). */
  variantNumber: number
}

/** Input specification for a single face variant designed by the Casting Director agent. */
export interface FaceVariantInputItem {
  /** Short 2–4 word character archetype label. */
  label: string
  /** Complete copy-ready Nano Banana Pro image generation prompt. */
  prompt: string
  /** Physical transformation summary (hair, facial hair, grooming, age/weight shift, skin). */
  transformation: string
  /** 1-based variant number (`1` through `10`). */
  variantNumber: number
  /** Period/world-consistent wardrobe and collar framing. */
  wardrobe: string
}

/** Result item for a single generated Nano Banana Pro face variant. */
export interface FaceVariantResultItem extends FaceVariantInputItem {
  /** Error message if generation failed for this variant. */
  error?: string
  /** Public URL or data URI of the generated 3:4 portrait. */
  imageUrl?: string
  /** Whether the portrait was generated successfully. */
  success: boolean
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

/** Active stage in the 6-step agentic casting and burst shooting workflow. */
export type WorkflowStage = "burst" | "scene" | "selfie" | "variants"
