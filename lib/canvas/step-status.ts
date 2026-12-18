import type { CanvasStepId } from "@/lib/atoms"
import type { PipelineCounts } from "@/lib/canvas/pipeline-counts"
import {
  BURST_VIDEO_COUNT,
  DIRECTOR_VIDEO_COUNT,
  MAX_DIRECTOR_FRAMES,
} from "@/lib/pipeline/constants"

/**
 * One place for the state of each pipeline step. The step header, the dock, and
 * the edges all read from here, so a step is never busy in one and idle in
 * another. They differ only where noted: an edge unlocks on the step before it
 * has produced something, a header also unlocks when its own step already holds
 * a result.
 */

/** True when Step 03 · Casting was bypassed (either Direct Cast mode or direct sheet upload without casting). */
export function isCastingSkipped(counts: PipelineCounts): boolean {
  return (
    counts.isDirectCast ||
    (counts.uploadedSheetsCount > 0 &&
      !counts.castingRun &&
      counts.mainSelectedCount === 0)
  )
}

/** True when Step 01 · Reference was bypassed by uploading character sheets directly in Step 04. */
export function isReferenceSkipped(counts: PipelineCounts): boolean {
  return (
    counts.uploadedSheetsCount > 0 &&
    !counts.selfieImage &&
    !counts.castingRun &&
    counts.extraCharactersCount === 0
  )
}

/** True when the user can jump directly from Reference to Sheets (no casting run or cast yet). */
export function canSkipToSheets(counts: PipelineCounts): boolean {
  return !counts.castingRun && counts.selectedCount === 0
}

/** True while the step's run is in flight. */
export function resolveStepBusy(
  stepId: CanvasStepId,
  counts: PipelineCounts
): boolean {
  switch (stepId) {
    case "casting":
      return counts.castingIsBusy
    case "sheets":
      return counts.sheetsIsBusy
    case "videoSheets":
      return counts.videoSheetsIsBusy
    case "previz":
      return counts.previzIsBusy
    case "bursts":
      return counts.burstsIsBusy
    case "selects":
      return counts.selectsIsBusy
    case "shotList":
      return !counts.isStoryboardDisabled && counts.shotListIsBusy
    case "director":
      return counts.directorIsBusy
    case "reference":
    case "scene":
    case "props":
      return false
  }
}

/** True when a step header is reachable (its input exists, or it already holds a result). */
export function resolveStepUnlocked(
  stepId: CanvasStepId,
  counts: PipelineCounts
): boolean {
  switch (stepId) {
    case "reference":
      return true
    case "props":
      return Boolean(
        counts.selfieImage ||
        counts.castingRun ||
        counts.propCounts.total > 0 ||
        counts.selectedCount > 0 ||
        counts.sceneStillImage
      )
    case "casting":
      return Boolean(counts.selfieImage || counts.castingRun)
    case "sheets":
      return true
    case "videoSheets":
      return counts.selectedCount > 0 || counts.readyVideoSheetsCount > 0
    case "scene":
      return counts.selectedCount > 0 || Boolean(counts.sceneStillImage)
    case "previz":
      return Boolean(
        (counts.selectedCount > 0 && counts.sceneStillImage) ||
        counts.previzState
      )
    case "bursts":
      return Boolean(
        (counts.selectedCount > 0 && counts.sceneStillImage) || counts.burstRun
      )
    case "selects":
      return counts.readyBurstsCount > 0 || counts.selectSets.length > 0
    case "shotList":
      return (
        counts.isStoryboardDisabled ||
        counts.selectedFramesCount > 0 ||
        counts.shotCount > 0
      )
    case "director":
      return counts.selectedFramesCount > 0 || Boolean(counts.directorRun)
  }
}

/** True when the edge flowing into a step is solid: the step before it has produced something. */
export function resolveEdgeUnlocked(
  toStep: CanvasStepId,
  counts: PipelineCounts,
  fromStep?: CanvasStepId
): boolean {
  switch (toStep) {
    case "reference":
      return false
    case "props":
      return Boolean(counts.selfieImage || counts.castingRun)
    case "sheets":
      return fromStep === "reference"
        ? counts.extraCharactersCount > 0
        : counts.mainSelectedCount > 0
    case "videoSheets":
      return counts.selectedCount > 0
    case "scene":
      return counts.selectedCount > 0
    case "selects":
      return counts.readyBurstsCount > 0
    case "shotList":
      return (
        !counts.isStoryboardDisabled &&
        (counts.selectedFramesCount > 0 || counts.shotCount > 0)
      )
    default:
      return resolveStepUnlocked(toStep, counts)
  }
}

/** The step header's status pill text, or `null` when there is nothing to say. */
export function resolveStepPill(
  stepId: CanvasStepId,
  counts: PipelineCounts
): string | null {
  switch (stepId) {
    case "reference":
      return isReferenceSkipped(counts) ? "Skipped" : null
    case "scene":
      return null
    case "casting":
      if (isCastingSkipped(counts)) return "Skipped"
      if (counts.castingRun?.status === "directing") return "Directing"
      if (counts.castingRun?.status === "generating") {
        return `${counts.readyVariantsCount}/10`
      }
      return counts.mainSelectedCount > 0
        ? `${counts.mainSelectedCount} selected`
        : null
    case "sheets":
      if (counts.sheetsIsBusy) {
        return `${counts.readySheetsCount}/${counts.selectedCount}`
      }
      return counts.selectedCount > 0
        ? `${counts.readySheetsCount} ready`
        : null
    case "videoSheets":
      if (counts.videoSheetsIsBusy) {
        return counts.videoSheetGeneratingCount > 0
          ? `${counts.readyVideoSheetsCount}/${counts.selectedCount}`
          : "Designing voices"
      }
      if (counts.readyVideoSheetsCount > 0) {
        return `${counts.readyVideoSheetsCount}/${counts.selectedCount} ready`
      }
      return counts.voicedCastCount > 0
        ? `${counts.voicedCastCount}/${counts.selectedCount} voiced`
        : null
    case "props":
      return counts.propCounts.total > 0
        ? `${counts.propCounts.included}/${counts.propCounts.total} included`
        : null
    case "previz":
      if (!counts.previzHighFidelity) {
        return counts.previzState?.status === "done" ? "Basic shapes" : null
      }
      if (counts.previzIsBusy) {
        return `${counts.previzMeshes.ready}/${counts.previzMeshes.total} meshes`
      }
      return counts.previzState?.status === "done"
        ? `${counts.previzMeshes.ready} meshes`
        : null
    case "bursts":
      if (
        counts.burstRun?.status === "waiting" ||
        counts.burstRun?.status === "directing"
      ) {
        return "Staging"
      }
      if (counts.burstRun?.status === "generating") {
        return `${counts.readyBurstsCount}/${counts.plannedBurstsCount}`
      }
      return `${counts.enabledBurstsCount}/${BURST_VIDEO_COUNT} active`
    case "selects":
      if (counts.selectsIsBusy) return `Analysing ${counts.analysingSelectsCount}`
      return counts.selectedFramesCount > 0
        ? `${counts.selectedFramesCount} selects`
        : null
    case "shotList":
      if (counts.isStoryboardDisabled) return "Skipped"
      if (counts.shotListIsBusy) return "Drafting"
      return counts.shotCount > 0
        ? `${counts.shotCount} shot${counts.shotCount === 1 ? "" : "s"}`
        : null
    case "director":
      if (counts.directorRun?.status === "directing") return "Directing"
      if (counts.directorRun?.status === "generating") {
        return `${counts.readyDirectorVideosCount}/${DIRECTOR_VIDEO_COUNT}`
      }
      return counts.directorFramesCount > 0
        ? `${counts.directorFramesCount}/${MAX_DIRECTOR_FRAMES} stills`
        : null
  }
}

/** The dock pill's compact numeric badge, or `undefined` when there is nothing to show. */
export function resolveStepBadge(
  stepId: CanvasStepId,
  counts: PipelineCounts
): string | undefined {
  switch (stepId) {
    case "reference":
    case "scene":
      return undefined
    case "casting":
      return counts.castingIsBusy && counts.readyVariantsCount > 0
        ? `${counts.readyVariantsCount}/10`
        : undefined
    case "sheets":
      if (counts.selectedCount === 0) return undefined
      return counts.sheetsIsBusy
        ? `${counts.readySheetsCount}/${counts.selectedCount}`
        : `${counts.selectedCount}`
    case "videoSheets":
      if (counts.videoSheetsIsBusy && counts.selectedCount > 0) {
        return `${counts.readyVideoSheetsCount}/${counts.selectedCount}`
      }
      return counts.readyVideoSheetsCount > 0
        ? `${counts.readyVideoSheetsCount}`
        : undefined
    case "props":
      return counts.propCounts.included > 0
        ? `${counts.propCounts.included}`
        : undefined
    case "previz":
      return counts.previzIsBusy && counts.previzHighFidelity
        ? `${counts.previzMeshes.ready}/${counts.previzMeshes.total}`
        : undefined
    case "selects":
      return counts.selectedFramesCount > 0
        ? `${counts.selectedFramesCount}`
        : undefined
    case "bursts":
      return counts.burstsIsBusy && counts.readyBurstsCount > 0
        ? `${counts.readyBurstsCount}/${counts.plannedBurstsCount}`
        : undefined
    case "shotList":
      if (counts.isStoryboardDisabled) return undefined
      return counts.shotCount > 0 ? `${counts.shotCount}` : undefined
    case "director":
      if (counts.directorIsBusy) {
        return `${counts.readyDirectorVideosCount}/${DIRECTOR_VIDEO_COUNT}`
      }
      if (counts.readyDirectorVideosCount > 0) {
        return `${counts.readyDirectorVideosCount}`
      }
      return counts.directorFramesCount > 0
        ? `${counts.directorFramesCount}`
        : undefined
  }
}

/** True when a step's pipeline is visually de-emphasized ("Skip casting", direct sheet upload, or storyboard off). */
export function resolveStepDimmed(
  stepId: CanvasStepId,
  counts: PipelineCounts
): boolean {
  if (stepId === "reference") return isReferenceSkipped(counts)
  if (stepId === "casting") return isCastingSkipped(counts)
  if (stepId === "shotList") return counts.isStoryboardDisabled
  return false
}

/** Lock state and status pill text for one pipeline step-group header. */
export interface StepGroupStatus {
  isBusy: boolean
  /** True when this step is visually de-emphasized (e.g. "Skip casting" mode). */
  isDimmed: boolean
  isUnlocked: boolean
  statusPill: string | null
}

/** Resolves a step-group header's lock state and status pill from the shared pipeline counts. */
export function resolveStepGroupStatus(
  stepId: CanvasStepId,
  counts: PipelineCounts
): StepGroupStatus {
  return {
    isBusy: resolveStepBusy(stepId, counts),
    isDimmed: resolveStepDimmed(stepId, counts),
    isUnlocked: resolveStepUnlocked(stepId, counts),
    statusPill: resolveStepPill(stepId, counts),
  }
}

/** Picks whichever step group the canvas should treat as "active" right now. */
export function resolveActiveStepId(
  counts: PipelineCounts,
  focusedStepId: CanvasStepId | undefined
): CanvasStepId {
  if (focusedStepId) return focusedStepId
  if (counts.directorRun) return "director"
  if (counts.shotCount > 0 && !counts.isStoryboardDisabled) return "shotList"
  if (counts.burstRun) return "bursts"
  if (counts.previzState) return "previz"
  if (counts.sceneStillImage) return "scene"
  if (counts.readyVideoSheetsCount > 0 || counts.videoSheetsIsBusy) {
    return "videoSheets"
  }
  if (counts.selectedCount > 0) return "sheets"
  if (counts.castingRun) return "casting"
  return "reference"
}
