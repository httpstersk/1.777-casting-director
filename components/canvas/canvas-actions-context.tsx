"use client"

import { useViewportStore, type ViewportStore } from "@xyflow/react"
import { createContext, use } from "react"

import type { CanvasStepId } from "@/lib/atoms"
import type {
  BurstId,
  DirectorVariationNumber,
  FaceVariantResultItem,
  PrevizCamera,
  PrevizEdit,
  VoiceOptionId,
} from "@/lib/pipeline/types"

/** Stable callbacks exposed to custom React Flow nodes via context. */
export interface CanvasActionsContextValue {
  /** Adds wardrobe reference images to an additional character and regenerates its sheet. */
  addExtraCharacterWardrobeImages: (
    id: string,
    files: readonly File[]
  ) => Promise<void>
  /** Adds one Step 01 additional character per uploaded portrait (up to the character cap). */
  addExtraCharacters: (files: readonly File[]) => Promise<void>
  /** Adds one Step 05 prop node per uploaded image file (up to the prop cap). */
  addPropSheets: (files: readonly File[]) => Promise<void>
  /** Adds up to 5 reference portrait angles of the same subject in Step 01. */
  addSelfieImages: (files: readonly File[]) => Promise<void>
  /** Uploads one or more character sheet images directly in Step 03 (skipping Reference and Casting). */
  addUploadedCharacterSheets: (files: readonly File[]) => Promise<string | null>
  /** Adds wardrobe reference images to the main character in Step 01. */
  addWardrobeImages: (files: readonly File[]) => Promise<void>
  /** Regenerates an additional character's sheet to apply updated wardrobe notes. */
  applyExtraCharacterWardrobe: (id: string) => Promise<void>
  /** Lays out the scene and builds a mesh for each character and prop that has none yet. */
  buildPreviz: () => Promise<void>
  /** Confirms selected cast and glides viewport to Step 05 Scene. */
  confirmCastAndProceedToScene: () => void
  /** Invents 3 persona-first Seed Audio 1.5 voice options (`A`, `B`, `C`) for `slot`. */
  designCharacterVoices: (
    slot: number,
    directionNote?: string
  ) => Promise<void>
  /** Designs 3 Seed Audio 1.5 voices for every ready-sheet cast slot missing a voice. */
  designMissingVoices: () => Promise<void>
  /** Enhances an uploaded character voice via `veed/clean-audio` + local `ffmpeg` polish. */
  enhanceCharacterVoice: (slot: number) => Promise<void>
  /** Copies a previz set piece beside the original and returns the copy's id. */
  duplicatePrevizSetPiece: (id: string) => string | null
  /** Drafts the unedited Step 09 shots from the selected stills right away. Hand-edited shots are kept. */
  draftShotList: () => void
  /** Reconciles the storyboard slots with the selection and duration, then drafts the stale ones after a short pause. */
  syncShotList: () => void
  /** Opens the director chat with one draft attached so the user can say what to change. */
  discussDirectorVideo: (
    takeNumber: number,
    variationNumber: DirectorVariationNumber
  ) => void
  /** Writes the Director brief. A written brief turns the Shot List storyboard off. */
  setDirectorBrief: (value: string) => void
  /** Smoothly pans & zooms the canvas viewport to a step group. */
  focusStep: (stepId: CanvasStepId) => void
  /** Generates 10s Character Video Sheets for all voiced cast members lacking a fresh sheet. */
  generateAllVideoSheets: () => Promise<void>
  /** Directs and renders a 10s Character Video Sheet (close-up speaking + silent turnaround) for `slot`. */
  generateCharacterVideoSheet: (slot: number) => Promise<void>
  /** Uploads and persists the 16:9 Scene Visual Still (`@Image 1`). */
  handleSceneStillUpload: (file: File) => Promise<void>
  /** Uploads and persists the 3:4 reference portrait (`Image 1`). */
  handleSelfieUpload: (file: File) => Promise<void>
  /** Pauses all 3 burst monitor `<video>` elements simultaneously. */
  pauseAllBursts: () => void
  /** Synchronizes and plays all 3 burst monitor `<video>` elements from `0:00`. */
  playAllBursts: () => void
  /** Has the Scene Camera Analyst read the current scene still again, replacing the Camera field on success. */
  reanalyzeSceneStill: () => Promise<void>
  /** Has the layout agent place the previz scene again, keeping built meshes. */
  reblockPreviz: () => Promise<void>
  /** Steps the previz world forward again after an undo. */
  redoPreviz: () => void
  /** Deletes a previz set piece. */
  removePrevizSetPiece: (id: string) => void
  /** Removes the voice that represents the character in `slot`. */
  removeCharacterVoice: (slot: number) => void
  /** Removes an additional character, its sheet, and its voice from the cast. */
  removeExtraCharacter: (id: string) => Promise<void>
  /** Removes one wardrobe reference image from an additional character and regenerates its sheet. */
  removeExtraCharacterWardrobeImage: (
    id: string,
    imageIndex: number
  ) => Promise<void>
  /** Removes a prop node from Step 05. */
  removePropSheet: (id: string) => void
  /** Removes one reference portrait angle from Step 01. */
  removeSelfieImage: (index: number) => void
  /** Removes a user-uploaded character sheet and its voice from Step 03. */
  removeUploadedCharacterSheet: (slot: number) => void
  /** Removes one wardrobe reference image from the main character in Step 01. */
  removeWardrobeImage: (index: number) => void
  /** Renames an additional character. */
  renameExtraCharacter: (id: string, label: string) => void
  /** Updates an additional character's wardrobe text notes. */
  setExtraCharacterWardrobeNotes: (id: string, notes: string) => void
  /** Promotes a secondary reference portrait to primary (index 0) in Step 01. */
  setPrimarySelfieImage: (index: number) => void
  /** Updates the main character's wardrobe text notes (cancelling any in-flight auto-fill). */
  setWardrobeNotes: (value: string) => void
  /** Updates the display label of a prop node. */
  renamePropSheet: (id: string, label: string) => void
  /** Updates the character name of a user-uploaded character sheet. */
  renameUploadedCharacterSheet: (slot: number, label: string) => void
  /** Swaps an additional character's portrait and regenerates its sheet. */
  replaceExtraCharacter: (id: string, file: File) => Promise<void>
  /** Replaces the image of an existing prop node. */
  replacePropSheet: (id: string, file: File) => Promise<void>
  /** Replaces one reference portrait angle in place in Step 01. */
  replaceSelfieImage: (index: number, file: File) => Promise<void>
  /** Replaces the image of a user-uploaded character sheet, keeping its name and voice. */
  replaceUploadedCharacterSheet: (
    slot: number,
    file: File
  ) => Promise<string | null>
  /** Puts every previz object back as the layout agent placed it. */
  resetPrevizWorld: () => void
  /** Builds the mesh of one failed previz character or prop again. */
  retryPrevizAsset: (assetId: string) => Promise<void>
  /** Uploads a rendered previz blocking frame, replacing the previous one. */
  savePrevizSnapshot: (dataUri: string) => Promise<void>
  /** Hides or shows a previz set piece. */
  setPrevizObjectHidden: (id: string, hidden: boolean) => void
  /** Shows every hidden previz set piece again. */
  showAllPrevizObjects: () => void
  /** Sets, or with `null` clears, the user's transform of one previz object other than the camera. */
  transformPrevizObject: (id: string, edit: PrevizEdit | null) => void
  /** Binds a ready Seed Audio 1.5 audition option into `characterVoices` for `slot`. */
  selectVoiceOption: (slot: number, optionId: VoiceOptionId) => void
  /** Saves per-character signature moves & demeanor notes for Voice Design and Video Sheets. */
  setCharacterPerformanceNotes: (slot: number, notes: string) => void
  /** Saves an optional per-character voice accent override for Voice Design, Video Sheets, and Epic Director. */
  setCharacterVoiceAccent: (slot: number, accent: string) => void
  /** Toggles whether a character's Video Sheet is sent as a `@Video` reference to Epic Director. */
  toggleVideoSheetUseInDirector: (slot: number, checked?: boolean) => void
  /** Completes a ready 480p Draft Video Sheet at 1080p. */
  upscaleCharacterVideoSheet: (slot: number) => Promise<void>
  /** Steps the previz world back one edit. */
  undoPreviz: () => void
  /** Sets the camera the blocking frame is rendered from; `null` follows the layout's camera. */
  setPrevizBlockingCamera: (camera: PrevizCamera | null) => void
  /** Chooses fal 3D meshes (true) or basic shapes that never call fal (false). */
  setPrevizHighFidelity: (highFidelity: boolean) => void
  /** Turns on or off sending the blocking frame to Bursts. */
  setPrevizUseInBursts: (useInBursts: boolean) => void
  /** Regenerates a single Step 10 Epic Director draft in place; `takeId` is `null` for the original run. */
  retryDirectorVideo: (
    takeId: string | null,
    variationNumber: DirectorVariationNumber
  ) => Promise<void>
  /** Re-runs the Frame Selects Editor for a single ready burst clip. */
  retryBurstFrames: (burstId: BurstId) => Promise<void>
  /** Regenerates a single 5s Seedance burst video in place. */
  retryBurstVideo: (burstId: BurstId) => Promise<void>
  /** Regenerates a single 3:4 casting portrait in place. */
  retryCastingVariant: (variantNumber: number) => Promise<void>
  /** Retries a failed character sheet query. */
  retryCharacterSheet: (variantNumber: number) => void
  /** Re-synthesizes a single failed Seed Audio 1.5 voice audition option. */
  retryVoiceOption: (slot: number, optionId: VoiceOptionId) => Promise<void>
  /** Launches Step 08 Burst Shooting Director streaming run. */
  runBurstShooting: () => Promise<void>
  /** Launches Step 02 Face Variation Casting Director streaming run. */
  runCastingDirector: () => Promise<void>
  /** Skips Step 02 entirely and generates the character sheet directly from the selfie. */
  runDirectCast: () => void
  /** Launches the Step 10 Epic Director run (two directed videos). */
  runDirector: () => Promise<void>
  /** Adds or removes a Step 08 still (by `imageUrl`) from the Director's selection. */
  toggleDirectorFrame: (imageUrl: string) => void
  /** Switches an enhanced uploaded character voice between its enhanced and original MP3. */
  toggleEnhancedCharacterVoice: (slot: number) => void
  /** Toggles whether a prop is included in the burst run. */
  togglePropSheetIncluded: (id: string) => void
  /** Toggles selection of a ready portrait variant into the cast. */
  toggleVariantSelection: (variant: FaceVariantResultItem) => void
  /** Converts an MP3, WAV, or M4A and makes it the voice of the character in `slot`. */
  uploadCharacterVoice: (slot: number, file: File) => Promise<void>
  /** Completes a ready 480p Step 07 burst draft at 1080p and swaps the finished clip into its tile. */
  upscaleBurstVideo: (burstId: BurstId) => Promise<void>
  /** Completes a ready Step 10 draft at 1080p and swaps the finished clip into its tile; `takeId` is `null` for the original run. */
  upscaleDirectorVideo: (
    takeId: string | null,
    variationNumber: DirectorVariationNumber
  ) => Promise<void>
}

const CanvasActionsContext = createContext<CanvasActionsContextValue | null>(
  null
)

export const CanvasActionsProvider = CanvasActionsContext

/** Reads the stable studio action callbacks inside a custom React Flow node. */
export function useCanvasActions(): CanvasActionsContextValue {
  const ctx = use(CanvasActionsContext)
  if (!ctx) {
    throw new Error(
      "useCanvasActions must be used within a CanvasActionsProvider."
    )
  }
  return ctx
}

const DETAIL_ZOOM_THRESHOLD = 0.42
const selectIsDetailVisible = (state: ViewportStore) =>
  state.transform[2] >= DETAIL_ZOOM_THRESHOLD

/**
 * Level-of-detail hook that returns `true` when the canvas zoom is `>= 0.42`.
 * Subscribes to React Flow v13's isolated viewport store with a boolean selector
 * so custom nodes only re-render when crossing the threshold, and never evaluate
 * on node, edge, or options store updates.
 */
export function useCanvasDetailVisible(): boolean {
  return useViewportStore(selectIsDetailVisible)
}
