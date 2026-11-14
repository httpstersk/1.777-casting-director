"use client"

import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"

import {
  burstRunAtom,
  castingRunAtom,
  castVariantNumbersAtom,
  characterSheetsStateMapAtom,
  directCastModeAtom,
  directorFramesAtom,
  isStoryboardDisabledAtom,
  directorRunAtom,
  previzAtom,
  previzHighFidelityAtom,
  propSheetsAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieImageAtom,
  shotListAtom,
  shotListStatusAtom,
  worldAtom,
} from "@/lib/atoms"
import type {
  BurstFrameSet,
  BurstRun,
  CastingRun,
  DirectorRun,
  PrevizState,
  WorldState,
} from "@/lib/pipeline/types"
import { isRunInFlight } from "@/lib/runs"
import { isWorldRunning, isWorldStale } from "@/lib/world/state"

const propCountsAtom = selectAtom(
  propSheetsAtom,
  (sheets) => ({
    included: sheets.filter((sheet) => sheet.isIncluded).length,
    total: sheets.length,
  }),
  (a, b) => a.included === b.included && a.total === b.total
)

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

/** Reads the pipeline atoms once and derives every cross-step count used by the canvas HUD. */
export function usePipelineCounts(): PipelineCounts {
  const selfieImage = useAtomValue(selfieImageAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const isDirectCast = useAtomValue(directCastModeAtom)
  const mainSelectedCount = useAtomValue(selectedVariantNumbersAtom).length
  const castVariantNumbers = useAtomValue(castVariantNumbersAtom)
  const sheetsMap = useAtomValue(characterSheetsStateMapAtom)
  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const propCounts = useAtomValue(propCountsAtom)
  const previzState = useAtomValue(previzAtom)
  const previzHighFidelity = useAtomValue(previzHighFidelityAtom)
  const worldState = useAtomValue(worldAtom)
  const burstRun = useAtomValue(burstRunAtom)
  const directorRun = useAtomValue(directorRunAtom)
  const directorFrames = useAtomValue(directorFramesAtom)
  const shotCount = useAtomValue(shotListAtom).length
  const shotListStatus = useAtomValue(shotListStatusAtom)
  const isStoryboardDisabled = useAtomValue(isStoryboardDisabledAtom)

  const selectedCount = castVariantNumbers.length
  const readyVariantsCount =
    castingRun?.variants.filter(
      (variant) => variant.status === "ready" && Boolean(variant.imageUrl)
    ).length ?? 0
  const readySheetsCount = castVariantNumbers.filter(
    (num) =>
      sheetsMap[num]?.status === "ready" &&
      Boolean(sheetsMap[num]?.sheetImageUrl)
  ).length
  const pendingSheetsCount = castVariantNumbers.filter(
    (num) => sheetsMap[num]?.status === "pending"
  ).length
  const readyBurstsCount =
    burstRun?.bursts.filter(
      (burst) => burst.status === "ready" && Boolean(burst.videoUrl)
    ).length ?? 0
  const readyDirectorVideosCount =
    directorRun?.videos.filter(
      (video) => video.status === "ready" && Boolean(video.videoUrl)
    ).length ?? 0
  const selectSets = Object.values(burstRun?.selects ?? {})
  const analysingSelectsCount = selectSets.filter(
    (set) => set?.status === "generating"
  ).length
  const selectedFramesCount = selectSets.reduce(
    (total, set) => total + (set?.frames.length ?? 0),
    0
  )

  return {
    analysingSelectsCount,
    burstRun,
    burstsIsBusy: isRunInFlight(burstRun),
    castingIsBusy: isRunInFlight(castingRun),
    castingRun,
    directorFramesCount: directorFrames.length,
    previzHighFidelity,
    previzIsBusy: previzState?.status === "generating",
    previzMeshes: {
      ready:
        previzState?.assets.filter((asset) => asset.status === "ready")
          .length ?? 0,
      total: previzState?.assets.length ?? 0,
    },
    previzState,
    worldIsBusy: isWorldRunning(worldState),
    worldIsStale: isWorldStale(worldState, sceneStillImage),
    worldKeptViews:
      worldState?.views.filter((view) => !view.isExcluded).length ?? 0,
    worldState,
    isStoryboardDisabled,
    shotCount,
    shotListIsBusy: shotListStatus === "drafting" && !isStoryboardDisabled,
    directorIsBusy: isRunInFlight(directorRun),
    directorRun,
    isDirectCast,
    mainSelectedCount,
    pendingSheetsCount,
    propCounts,
    readyBurstsCount,
    readyDirectorVideosCount,
    readySheetsCount,
    readyVariantsCount,
    sceneStillImage,
    selectedCount,
    selectedFramesCount,
    selectSets,
    selectsIsBusy: analysingSelectsCount > 0,
    selfieImage,
    sheetsIsBusy: pendingSheetsCount > 0,
  }
}
