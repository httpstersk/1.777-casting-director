"use client"

import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { useMemo } from "react"

import {
  burstRunAtom,
  castingRunAtom,
  characterSheetsStateMapAtom,
  directCastModeAtom,
  directorFramesAtom,
  directorRunAtom,
  propSheetsAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieImageAtom,
} from "@/lib/atoms"
import type {
  BurstFrameSet,
  BurstRun,
  CastingRun,
  DirectorRun,
} from "@/lib/pipeline/types"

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
  /** True while Step 06 is staging, directing, or generating. */
  burstsIsBusy: boolean
  /** True while Step 02 is directing or generating. */
  castingIsBusy: boolean
  castingRun: CastingRun | null
  /** Step 07 stills currently selected as Epic Director references. */
  directorFramesCount: number
  /** True while Step 08 is directing or generating. */
  directorIsBusy: boolean
  directorRun: DirectorRun | null
  isDirectCast: boolean
  /** Selected variants whose character sheet is still being composited. */
  pendingSheetsCount: number
  propCounts: { included: number; total: number }
  readyBurstsCount: number
  readyDirectorVideosCount: number
  readySheetsCount: number
  readyVariantsCount: number
  sceneStillImage: string | null
  selectedCount: number
  selectedFramesCount: number
  selectSets: (BurstFrameSet | undefined)[]
  /** True while any burst's Frame Selects Editor run is in flight. */
  selectsIsBusy: boolean
  selfieImage: string | null
  /** True while any selected variant's character sheet is still generating. */
  sheetsIsBusy: boolean
}

/** Reads the pipeline atoms once and derives every cross-step count used by the canvas HUD. */
export function usePipelineCounts(): PipelineCounts {
  const selfieImage = useAtomValue(selfieImageAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const isDirectCast = useAtomValue(directCastModeAtom)
  const selectedVariantNumbers = useAtomValue(selectedVariantNumbersAtom)
  const sheetsMap = useAtomValue(characterSheetsStateMapAtom)
  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const propCounts = useAtomValue(propCountsAtom)
  const burstRun = useAtomValue(burstRunAtom)
  const directorRun = useAtomValue(directorRunAtom)
  const directorFrames = useAtomValue(directorFramesAtom)

  return useMemo(() => {
    const selectedCount = selectedVariantNumbers.length
    const readyVariantsCount =
      castingRun?.variants.filter(
        (variant) => variant.status === "ready" && Boolean(variant.imageUrl)
      ).length ?? 0
    const readySheetsCount = selectedVariantNumbers.filter(
      (num) =>
        sheetsMap[num]?.status === "ready" &&
        Boolean(sheetsMap[num]?.sheetImageUrl)
    ).length
    const pendingSheetsCount = selectedVariantNumbers.filter(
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
      burstsIsBusy:
        burstRun?.status === "waiting" ||
        burstRun?.status === "directing" ||
        burstRun?.status === "generating",
      castingIsBusy:
        castingRun?.status === "directing" ||
        castingRun?.status === "generating",
      castingRun,
      directorFramesCount: directorFrames.length,
      directorIsBusy:
        directorRun?.status === "waiting" ||
        directorRun?.status === "directing" ||
        directorRun?.status === "generating",
      directorRun,
      isDirectCast,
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
  }, [
    burstRun,
    castingRun,
    directorFrames.length,
    directorRun,
    isDirectCast,
    propCounts,
    sceneStillImage,
    selectedVariantNumbers,
    selfieImage,
    sheetsMap,
  ])
}
