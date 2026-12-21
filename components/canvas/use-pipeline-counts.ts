"use client"

import { type Atom, atom, useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"

import {
  burstRunAtom,
  canvasFocusRequestAtom,
  type CanvasStepId,
  castingRunAtom,
  castVariantNumbersAtom,
  characterSheetsStateMapAtom,
  characterVideoSheetsAtom,
  characterVoiceAccentsAtom,
  characterVoicesAtom,
  directCastModeAtom,
  directorFramesAtom,
  directorRunAtom,
  effectivePrevizHighFidelityAtom,
  enabledBurstIdsAtom,
  extraCharacterSlotsAtom,
  isStoryboardDisabledAtom,
  previzAtom,
  propSheetsAtom,
  sceneImagesAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieImageAtom,
  shotListLengthAtom,
  shotListStatusAtom,
  uploadedCharacterSheetSlotsAtom,
  voiceAuditionsAtom,
} from "@/lib/atoms"
import type { PipelineCounts } from "@/lib/canvas/pipeline-counts"
import {
  resolveRecommendedNextStepId,
  resolveStepLiveHint,
} from "@/lib/canvas/step-hints"
import {
  canSkipToSheets,
  resolveActiveStepId,
  resolveEdgeUnlocked,
  resolveStepBadge,
  resolveStepBusy,
  resolveStepDimmed,
  resolveStepGroupStatus,
} from "@/lib/canvas/step-status"
import { isPrevizBuilding } from "@/lib/previz/machine"
import { isRunInFlight } from "@/lib/runs"
import {
  isVideoSheetBusy,
  isVideoSheetReady,
  needsVideoSheetGeneration,
  isVoiceAuditionBusy,
} from "@/lib/video-sheets/machine"

const propCountsAtom = selectAtom(
  propSheetsAtom,
  (sheets) => ({
    included: sheets.filter((sheet) => sheet.isIncluded).length,
    total: sheets.length,
  }),
  (a, b) => a.included === b.included && a.total === b.total
)

export type { PipelineCounts } from "@/lib/canvas/pipeline-counts"

/**
 * Single derived atom holding all cross-step pipeline counts and run flags.
 * Every HUD surface reads either this atom or a narrow cached selector below
 * so `.filter()`/`.reduce()` passes execute once per state change instead of
 * once per mounted group/edge.
 */
export const pipelineCountsAtom = atom<PipelineCounts>((get) => {
  const selfieImage = get(selfieImageAtom)
  const castingRun = get(castingRunAtom)
  const isDirectCast = get(directCastModeAtom)
  const mainSelectedCount = get(selectedVariantNumbersAtom).length
  const extraCharactersCount = get(extraCharacterSlotsAtom).length
  const uploadedSheetsCount = get(uploadedCharacterSheetSlotsAtom).length
  const castVariantNumbers = get(castVariantNumbersAtom)
  const sheetsMap = get(characterSheetsStateMapAtom)
  const characterVoiceAccents = get(characterVoiceAccentsAtom)
  const characterVoices = get(characterVoicesAtom)
  const voiceAuditions = get(voiceAuditionsAtom)
  const characterVideoSheets = get(characterVideoSheetsAtom)
  const sceneImages = get(sceneImagesAtom)
  const sceneStillImage = get(sceneStillImageAtom)
  const propCounts = get(propCountsAtom)
  const previzState = get(previzAtom)
  const previzHighFidelity = get(effectivePrevizHighFidelityAtom)
  const burstRun = get(burstRunAtom)
  const enabledBurstsCount = get(enabledBurstIdsAtom).length
  const directorRun = get(directorRunAtom)
  const directorFrames = get(directorFramesAtom)
  const shotCount = get(shotListLengthAtom)
  const shotListStatus = get(shotListStatusAtom)
  const isStoryboardDisabled = get(isStoryboardDisabledAtom)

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
  const voicedCastCount = castVariantNumbers.filter((num) =>
    Boolean(characterVoices[num]?.audioUrl)
  ).length
  const missingVoiceCount = castVariantNumbers.filter(
    (num) =>
      sheetsMap[num]?.status === "ready" &&
      Boolean(sheetsMap[num]?.sheetImageUrl) &&
      !characterVoices[num]?.audioUrl
  ).length
  const readyVideoSheetsCount = castVariantNumbers.filter((num) =>
    isVideoSheetReady(characterVideoSheets[num])
  ).length
  const videoSheetGeneratingCount = castVariantNumbers.filter((num) =>
    isVideoSheetBusy(characterVideoSheets[num])
  ).length
  const voiceAuditionsBusyCount = castVariantNumbers.filter((num) =>
    isVoiceAuditionBusy(voiceAuditions[num])
  ).length
  const videoSheetMissingCount = castVariantNumbers.filter((num) => {
    const entry = sheetsMap[num]
    const voice = characterVoices[num]
    const videoSheet = characterVideoSheets[num]
    return needsVideoSheetGeneration({
      sheet: videoSheet,
      sheetImageUrl:
        entry?.status === "ready" ? entry.sheetImageUrl : undefined,
      voiceAccent: characterVoiceAccents[num] ?? "",
      voiceAudioUrl: voice?.audioUrl,
    })
  }).length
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
    directorIsBusy: isRunInFlight(directorRun),
    directorRun,
    enabledBurstsCount,
    extraCharactersCount,
    isDirectCast,
    isStoryboardDisabled,
    mainSelectedCount,
    missingVoiceCount,
    pendingSheetsCount,
    plannedBurstsCount,
    previzHighFidelity,
    previzIsBusy: isPrevizBuilding(previzState),
    previzMeshes: {
      ready:
        previzState?.assets.filter((asset) => asset.status === "ready")
          .length ?? 0,
      total: previzState?.assets.length ?? 0,
    },
    previzState,
    propCounts,
    readyBurstsCount,
    readyDirectorVideosCount,
    readySheetsCount,
    readyVariantsCount,
    readyVideoSheetsCount,
    sceneImageCount: sceneImages.length,
    sceneStillImage,
    selectedCount,
    selectedFramesCount,
    selectSets,
    selectsIsBusy: analysingSelectsCount > 0,
    selfieImage,
    sheetsIsBusy: pendingSheetsCount > 0,
    shotCount,
    shotListIsBusy: shotListStatus === "drafting" && !isStoryboardDisabled,
    uploadedSheetsCount,
    videoSheetGeneratingCount,
    videoSheetMissingCount,
    videoSheetsIsBusy:
      videoSheetGeneratingCount > 0 || voiceAuditionsBusyCount > 0,
    voicedCastCount,
  }
})

/** Subscribes to the shared derived pipeline counts atom. */
export function usePipelineCounts(): PipelineCounts {
  return useAtomValue(pipelineCountsAtom)
}

export interface EdgeVisualState {
  isAnimated: boolean
  isUnlocked: boolean
}

const edgeVisualStateAtoms = new Map<
  string,
  ReturnType<typeof selectAtom<PipelineCounts, EdgeVisualState>>
>()

/** Narrow cached selector for a single `PipelineEdge`. */
export function getEdgeVisualStateAtom(
  toStep: CanvasStepId,
  fromStep?: CanvasStepId
) {
  const key = `${fromStep ?? ""}:${toStep}`
  const cached = edgeVisualStateAtoms.get(key)
  if (cached) return cached

  const next = selectAtom(
    pipelineCountsAtom,
    (counts): EdgeVisualState => ({
      isAnimated: resolveStepBusy(toStep, counts),
      isUnlocked: resolveEdgeUnlocked(toStep, counts, fromStep),
    }),
    (a, b) => a.isAnimated === b.isAnimated && a.isUnlocked === b.isUnlocked
  )
  edgeVisualStateAtoms.set(key, next)
  return next
}

export interface StepGroupViewState {
  canSkipToSheets: boolean
  canStageSceneFromCasting: boolean
  canStageSceneFromSheets: boolean
  hasMissingVideoSheet: boolean
  hasMissingVoice: boolean
  hasReadyBursts: boolean
  hasSceneStill: boolean
  isBusy: boolean
  isDimmed: boolean
  isUnlocked: boolean
  statusPill: string | null
  videoSheetsIsBusy: boolean
}

const stepGroupViewAtoms = new Map<
  CanvasStepId,
  ReturnType<typeof selectAtom<PipelineCounts, StepGroupViewState>>
>()

function areStepGroupViewsEqual(
  a: StepGroupViewState,
  b: StepGroupViewState
): boolean {
  return (
    a.isBusy === b.isBusy &&
    a.isDimmed === b.isDimmed &&
    a.isUnlocked === b.isUnlocked &&
    a.statusPill === b.statusPill &&
    a.canSkipToSheets === b.canSkipToSheets &&
    a.hasSceneStill === b.hasSceneStill &&
    a.canStageSceneFromCasting === b.canStageSceneFromCasting &&
    a.canStageSceneFromSheets === b.canStageSceneFromSheets &&
    a.hasReadyBursts === b.hasReadyBursts &&
    a.hasMissingVoice === b.hasMissingVoice &&
    a.hasMissingVideoSheet === b.hasMissingVideoSheet &&
    a.videoSheetsIsBusy === b.videoSheetsIsBusy
  )
}

/** Narrow cached selector for a single `StepGroupNode`. */
export function getStepGroupViewAtom(stepId: CanvasStepId) {
  const cached = stepGroupViewAtoms.get(stepId)
  if (cached) return cached

  const next = selectAtom(
    pipelineCountsAtom,
    (counts): StepGroupViewState => {
      const { isBusy, isDimmed, isUnlocked, statusPill } =
        resolveStepGroupStatus(stepId, counts)
      return {
        canSkipToSheets:
          stepId === "reference" ? canSkipToSheets(counts) : false,
        canStageSceneFromCasting:
          stepId === "casting" &&
          counts.mainSelectedCount > 0 &&
          !counts.isDirectCast,
        canStageSceneFromSheets:
          (stepId === "sheets" || stepId === "videoSheets") &&
          counts.selectedCount > 0 &&
          counts.readySheetsCount === counts.selectedCount,
        hasMissingVideoSheet:
          stepId === "videoSheets" && counts.videoSheetMissingCount > 0,
        hasMissingVoice:
          stepId === "videoSheets" && counts.missingVoiceCount > 0,
        hasReadyBursts: stepId === "bursts" && counts.readyBurstsCount > 0,
        hasSceneStill: stepId === "sheets" && Boolean(counts.sceneStillImage),
        isBusy,
        isDimmed,
        isUnlocked,
        statusPill,
        videoSheetsIsBusy: stepId === "videoSheets" && counts.videoSheetsIsBusy,
      }
    },
    areStepGroupViewsEqual
  )
  stepGroupViewAtoms.set(stepId, next)
  return next
}

export interface StepCanvasHintState {
  isRecommendedNext: boolean
  liveHint: string | null
}

const stepCanvasHintAtoms = new Map<
  CanvasStepId,
  ReturnType<typeof selectAtom<PipelineCounts, StepCanvasHintState>>
>()

/** Narrow cached selector for a single `StepCanvasHint` pill. */
export function getStepCanvasHintStateAtom(stepId: CanvasStepId) {
  const cached = stepCanvasHintAtoms.get(stepId)
  if (cached) return cached

  const next = selectAtom(
    pipelineCountsAtom,
    (counts): StepCanvasHintState => {
      const isRecommendedNext = resolveRecommendedNextStepId(counts) === stepId
      return {
        isRecommendedNext,
        liveHint: isRecommendedNext
          ? resolveStepLiveHint(stepId, counts)
          : null,
      }
    },
    (a, b) =>
      a.isRecommendedNext === b.isRecommendedNext && a.liveHint === b.liveHint
  )
  stepCanvasHintAtoms.set(stepId, next)
  return next
}

/** Active pipeline step highlighted in the bottom dock. */
const activeCanvasStepIdAtom = atom<CanvasStepId>((get) =>
  resolveActiveStepId(
    get(pipelineCountsAtom),
    get(canvasFocusRequestAtom)?.stepId
  )
)

const activeDockStepAtoms = new Map<CanvasStepId, Atom<boolean>>()

/** Narrow cached selector telling one dock pill whether it is the active step. */
export function getIsDockStepActiveAtom(stepId: CanvasStepId): Atom<boolean> {
  const cached = activeDockStepAtoms.get(stepId)
  if (cached) return cached

  const next = atom((get) => get(activeCanvasStepIdAtom) === stepId)
  activeDockStepAtoms.set(stepId, next)
  return next
}

export interface DockStepViewState {
  badge: string | undefined
  isBusy: boolean
  isDimmed: boolean
}

const dockStepViewAtoms = new Map<
  CanvasStepId,
  ReturnType<typeof selectAtom<PipelineCounts, DockStepViewState>>
>()

/** Narrow cached selector for a single bottom-dock step pill. */
export function getDockStepViewAtom(stepId: CanvasStepId) {
  const cached = dockStepViewAtoms.get(stepId)
  if (cached) return cached

  const next = selectAtom(
    pipelineCountsAtom,
    (counts): DockStepViewState => ({
      badge: resolveStepBadge(stepId, counts),
      isBusy: resolveStepBusy(stepId, counts),
      isDimmed: resolveStepDimmed(stepId, counts),
    }),
    (a, b) =>
      a.badge === b.badge && a.isBusy === b.isBusy && a.isDimmed === b.isDimmed
  )
  dockStepViewAtoms.set(stepId, next)
  return next
}
