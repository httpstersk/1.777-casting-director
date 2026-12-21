import type {
  BurstFrameSet,
  BurstRun,
  CastingRun,
  DirectorRun,
  PrevizState,
} from "@/lib/pipeline/types"

/**
 * Counts and run-state derived from the pipeline atoms, shared by the top
 * bar, step-group headers, and pipeline edges so each one no longer re-reads
 * the same atoms and re-runs the same `.filter()`/`.reduce()` passes.
 *
 * Each consumer still decides its own per-step `isUnlocked`/badge text,
 * since those differ slightly by context (e.g. an edge into "Scene" only
 * unlocks on a cast selection, while the Scene step-group header also
 * unlocks once a still has been dropped).
 */
export interface PipelineCounts {
  /** Burst clips still being analysed by the Frame Selects Editor. */
  analysingSelectsCount: number
  burstRun: BurstRun | null
  /** True while Step 07 is staging, directing, or generating. */
  burstsIsBusy: boolean
  /** True while Step 02 is directing or generating. */
  castingIsBusy: boolean
  castingRun: CastingRun | null
  /** True while the previz layout or any mesh is building. */
  previzIsBusy: boolean
  /** True when previz builds fal meshes instead of basic shapes. */
  previzHighFidelity: boolean
  /** Meshes built so far, and how many the last build called for. */
  previzMeshes: { ready: number; total: number }
  previzState: PrevizState | null
  /** True while a written Director brief turns the Shot List step off. */
  isStoryboardDisabled: boolean
  /** Shots currently in the Step 09 shot list. */
  shotCount: number
  /** True while the Shot List Planner is drafting. */
  shotListIsBusy: boolean
  /** Step 08 stills currently selected as Epic Director references. */
  directorFramesCount: number
  /** True while Step 10 is directing or generating. */
  directorIsBusy: boolean
  directorRun: DirectorRun | null
  /** Burst methods currently switched on in Step 04 · Scene. */
  enabledBurstsCount: number
  /** Additional characters uploaded beside the main character in Step 01 · Reference. */
  extraCharactersCount: number
  isDirectCast: boolean
  /** Casting variants the user picked for the main character (excludes additional characters). */
  mainSelectedCount: number
  /** Ready-sheet cast members that do not have a voice yet (can run Seed Audio 1.5 Voice Design). */
  missingVoiceCount: number
  /** Cast members whose character sheet is still being composited. */
  pendingSheetsCount: number
  /** Total bursts expected for the current burst run. */
  plannedBurstsCount: number
  propCounts: { included: number; total: number }
  readyBurstsCount: number
  readyDirectorVideosCount: number
  readySheetsCount: number
  readyVariantsCount: number
  /** Cast members with a finished 10s Character Video Sheet in Step 04. */
  readyVideoSheetsCount: number
  /** Number of uploaded scene images (`0` empty, `1` single still, `2`–`6` mood board). */
  sceneImageCount?: number
  sceneStillImage: string | null
  /** Whole cast: the main character's selected variants plus every additional character. */
  selectedCount: number
  selectedFramesCount: number
  selectSets: (BurstFrameSet | undefined)[]
  /** True while any burst's Frame Selects Editor run is in flight. */
  selectsIsBusy: boolean
  selfieImage: string | null
  /** True while any cast member's character sheet is still generating. */
  sheetsIsBusy: boolean
  /** Character sheets uploaded directly in Step 03 · Sheets. */
  uploadedSheetsCount: number
  /** Cast members currently directing, rendering, or upscaling a Step 04 Video Sheet. */
  videoSheetGeneratingCount: number
  /** Voiced cast members with a ready image sheet that still lack a fresh Step 04 Video Sheet. */
  videoSheetMissingCount: number
  /** True while any character's voice audition or Video Sheet is in flight. */
  videoSheetsIsBusy: boolean
  /** Cast members that currently have a voice bound (uploaded or Seed Audio 1.5 designed). */
  voicedCastCount: number
}
