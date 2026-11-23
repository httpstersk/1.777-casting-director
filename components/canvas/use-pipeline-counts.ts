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
  enabledBurstIdsAtom,
  extraCharacterSlotsAtom,
  previzAtom,
  previzHighFidelityAtom,
  propSheetsAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieImageAtom,
  shotListAtom,
  shotListStatusAtom,
  uploadedCharacterSheetSlotsAtom,
} from "@/lib/atoms"
import type { PipelineCounts } from "@/lib/canvas/pipeline-counts"
import { isRunInFlight } from "@/lib/runs"

const propCountsAtom = selectAtom(
  propSheetsAtom,
  (sheets) => ({
    included: sheets.filter((sheet) => sheet.isIncluded).length,
    total: sheets.length,
  }),
  (a, b) => a.included === b.included && a.total === b.total
)

export type { PipelineCounts } from "@/lib/canvas/pipeline-counts"

/** Reads the pipeline atoms once and derives every cross-step count used by the canvas HUD. */
export function usePipelineCounts(): PipelineCounts {
  const selfieImage = useAtomValue(selfieImageAtom)
  const castingRun = useAtomValue(castingRunAtom)
  const isDirectCast = useAtomValue(directCastModeAtom)
  const mainSelectedCount = useAtomValue(selectedVariantNumbersAtom).length
  const extraCharactersCount = useAtomValue(extraCharacterSlotsAtom).length
  const uploadedSheetsCount = useAtomValue(
    uploadedCharacterSheetSlotsAtom
  ).length
  const castVariantNumbers = useAtomValue(castVariantNumbersAtom)
  const sheetsMap = useAtomValue(characterSheetsStateMapAtom)
  const sceneStillImage = useAtomValue(sceneStillImageAtom)
  const propCounts = useAtomValue(propCountsAtom)
  const previzState = useAtomValue(previzAtom)
  const previzHighFidelity = useAtomValue(previzHighFidelityAtom)
  const burstRun = useAtomValue(burstRunAtom)
  const enabledBurstsCount = useAtomValue(enabledBurstIdsAtom).length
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
  const plannedBurstsCount =
    burstRun?.bursts.length ||
    burstRun?.inputs?.burstIds?.length ||
    enabledBurstsCount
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
    isStoryboardDisabled,
    shotCount,
    shotListIsBusy: shotListStatus === "drafting" && !isStoryboardDisabled,
    directorIsBusy: isRunInFlight(directorRun),
    directorRun,
    enabledBurstsCount,
    extraCharactersCount,
    isDirectCast,
    mainSelectedCount,
    pendingSheetsCount,
    plannedBurstsCount,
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
    uploadedSheetsCount,
  }
}
