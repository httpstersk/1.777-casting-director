import type {
  BurstFrameSet,
  BurstRun,
  CastingRun,
  DirectorRun,
  PrevizState,
  WorldState,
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
  /** True while an Atlas stage (pose, views, or splat) is in flight. */
  worldIsBusy: boolean
  /** True when the world was made from a scene still that has since been replaced. */
  worldIsStale: boolean
  /** Views the user has not dropped from the splat. */
  worldKeptViews: number
  worldState: WorldState | null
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
  isDirectCast: boolean
  /** Casting variants the user picked for the main character (excludes additional characters). */
  mainSelectedCount: number
  /** Cast members whose character sheet is still being composited. */
  pendingSheetsCount: number
  propCounts: { included: number; total: number }
  readyBurstsCount: number
  readyDirectorVideosCount: number
  readySheetsCount: number
  readyVariantsCount: number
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
}
