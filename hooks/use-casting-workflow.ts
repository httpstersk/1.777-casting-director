"use client"

import { useSetAtom } from "jotai"

import { inspectedMediaAtom, requestCanvasFocusAtom } from "@/lib/atoms"

import { useBurstVideosMutation } from "./use-burst-videos-mutation"
import { useCastingThreads } from "./use-casting-threads"
import { useCastingVariantsMutation } from "./use-casting-variants-mutation"
import { useCharacterSheetsQueries } from "./use-character-sheets-queries"
import { useDirectorBriefDraft } from "./use-director-brief-draft"
import { useDirectorVideosMutation } from "./use-director-videos-mutation"
import { usePropSheets } from "./use-prop-sheets"

/**
 * Facade hook composing the modular TanStack Query, streaming NDJSON, and IndexedDB
 * thread hooks for the 8-step canvas pipeline:
 * - {@link useCastingThreads} (IndexedDB multi-thread history & local media lifecycle)
 * - {@link useCastingVariantsMutation} (Step 01 Reference & Step 02 Casting)
 * - {@link useCharacterSheetsQueries} (Step 03 Character Sheets)
 * - {@link usePropSheets} (Step 05 Props)
 * - {@link useBurstVideosMutation} (Step 04 Scene & Step 06 Bursts)
 * - {@link useDirectorVideosMutation} (Step 08 Epic Director)
 */
export function useCastingWorkflow() {
  const setInspectedMedia = useSetAtom(inspectedMediaAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const castingVariants = useCastingVariantsMutation()
  const characterSheets = useCharacterSheetsQueries()
  const propSheets = usePropSheets()
  const directorBriefDraft = useDirectorBriefDraft()
  const burstVideos = useBurstVideosMutation({
    ensureAllSelectedSheetsReady: characterSheets.ensureAllSelectedSheetsReady,
    onBurstsDone: (options) => void directorBriefDraft.draftFromBursts(options),
    onBurstsStart: directorBriefDraft.cancelDirectorBriefDraft,
    propSheets: propSheets.propSheets,
    selectedVariants: characterSheets.selectedVariants,
  })
  const directorVideos = useDirectorVideosMutation()
  const threadHistory = useCastingThreads({
    resetBurstMutation: burstVideos.resetBurstMutation,
    resetCastingMutation: castingVariants.resetCastingMutation,
    resetDirectorBriefDraft: directorBriefDraft.resetDirectorBriefDraft,
    resetDirectorMutation: directorVideos.resetDirectorMutation,
  })

  return {
    activeThreadId: threadHistory.activeThreadId,
    addPropSheets: propSheets.addPropSheets,
    burstError: burstVideos.burstError,
    burstRun: burstVideos.burstRun,
    burstStatusMessage: burstVideos.burstStatusMessage,
    castingError: castingVariants.castingError,
    castingRun: castingVariants.castingRun,
    characterSheetsMap: characterSheets.characterSheetsMap,
    characterSheetsProgress: characterSheets.characterSheetsProgress,
    confirmCastAndProceedToScene: characterSheets.confirmCastAndProceedToScene,
    createNewThread: threadHistory.createNewThread,
    deleteThread: threadHistory.deleteThread,
    focusStep: (stepId: Parameters<typeof requestCanvasFocus>[0]["stepId"]) =>
      requestCanvasFocus({ reason: "user", stepId }),
    handleSceneStillUpload: burstVideos.handleSceneStillUpload,
    handleSelfieUpload: castingVariants.handleSelfieUpload,
    isBurstLoading: burstVideos.isBurstLoading,
    isCastingLoading: castingVariants.isCastingLoading,
    isDirectorLoading: directorVideos.isDirectorLoading,
    isThreadsHydrated: threadHistory.isThreadsHydrated,
    openLightbox: setInspectedMedia,
    propSheets: propSheets.propSheets,
    removePropSheet: propSheets.removePropSheet,
    renamePropSheet: propSheets.renamePropSheet,
    renameThread: threadHistory.renameThread,
    replacePropSheet: propSheets.replacePropSheet,
    resetWorkflow: threadHistory.resetActiveThread,
    retryBurstFrames: burstVideos.retryBurstFrames,
    retryBurstVideo: burstVideos.retryBurstVideo,
    retryCastingVariant: castingVariants.retryCastingVariant,
    retryCharacterSheet: characterSheets.retryCharacterSheet,
    retryDirectorVideo: directorVideos.retryDirectorVideo,
    runBurstShooting: burstVideos.runBurstShooting,
    runCastingDirector: castingVariants.runCastingDirector,
    runDirectCast: castingVariants.runDirectCast,
    runDirector: directorVideos.runDirector,
    sceneBrief: burstVideos.sceneBrief,
    sceneStillFileName: burstVideos.sceneStillFileName,
    sceneStillImage: burstVideos.sceneStillImage,
    selectedCharacterSheets: characterSheets.selectedCharacterSheets,
    selectedVariantNumbers: characterSheets.selectedVariantNumbers,
    selectedVariants: characterSheets.selectedVariants,
    selectThread: threadHistory.selectThread,
    selfieFileName: castingVariants.selfieFileName,
    selfieImage: castingVariants.selfieImage,
    setSceneBrief: burstVideos.setSceneBrief,
    setSteeringNotes: castingVariants.setSteeringNotes,
    steeringNotes: castingVariants.steeringNotes,
    threads: threadHistory.threads,
    togglePropSheetIncluded: propSheets.togglePropSheetIncluded,
    toggleDirectorFrame: directorVideos.toggleDirectorFrame,
    toggleVariantSelection: characterSheets.toggleVariantSelection,
  }
}
