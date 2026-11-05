"use client"

import { useSetAtom } from "jotai"

import { requestCanvasFocusAtom } from "@/lib/atoms"

import { useBurstVideosMutation } from "./use-burst-videos-mutation"
import { useCastingThreads } from "./use-casting-threads"
import { useCastingVariantsMutation } from "./use-casting-variants-mutation"
import { useCharacterSheetsQueries } from "./use-character-sheets-queries"
import { useDirectorStoryIdeas } from "./use-director-story-ideas"
import { useDirectorVideosMutation } from "./use-director-videos-mutation"
import { useExtraCharacters } from "./use-extra-characters"
import { usePropSheets } from "./use-prop-sheets"

/**
 * Facade hook composing the modular TanStack Query, streaming NDJSON, and IndexedDB
 * thread hooks for the 8-step canvas pipeline:
 * - {@link useCastingThreads} (IndexedDB multi-thread history & local media lifecycle)
 * - {@link useCastingVariantsMutation} (Step 01 Reference & Step 02 Casting)
 * - {@link useExtraCharacters} (Step 01 additional characters)
 * - {@link useCharacterSheetsQueries} (Step 03 Character Sheets)
 * - {@link usePropSheets} (Step 05 Props)
 * - {@link useBurstVideosMutation} (Step 04 Scene & Step 06 Bursts)
 * - {@link useDirectorVideosMutation} (Step 08 Epic Director)
 */
export function useCastingWorkflow() {
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const castingVariants = useCastingVariantsMutation()
  const extraCharacters = useExtraCharacters()
  const characterSheets = useCharacterSheetsQueries()
  const propSheets = usePropSheets()
  const storyIdeas = useDirectorStoryIdeas()
  const burstVideos = useBurstVideosMutation({
    ensureAllSelectedSheetsReady: characterSheets.ensureAllSelectedSheetsReady,
    onBurstsDone: (options) => void storyIdeas.draftFromBursts(options),
    onBurstsStart: storyIdeas.clearStoryIdeas,
    propSheets: propSheets.propSheets,
    selectedVariants: characterSheets.selectedVariants,
  })
  const directorVideos = useDirectorVideosMutation()
  const threadHistory = useCastingThreads({
    cancelStoryIdeas: storyIdeas.cancelStoryIdeas,
    resetBurstMutation: burstVideos.resetBurstMutation,
    resetCastingMutation: castingVariants.resetCastingMutation,
    resetDirectorMutation: directorVideos.resetDirectorMutation,
  })

  return {
    activeThreadId: threadHistory.activeThreadId,
    addExtraCharacters: extraCharacters.addExtraCharacters,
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
    propSheets: propSheets.propSheets,
    refreshStoryIdeas: storyIdeas.refreshStoryIdeas,
    removeExtraCharacter: extraCharacters.removeExtraCharacter,
    removePropSheet: propSheets.removePropSheet,
    renameExtraCharacter: extraCharacters.renameExtraCharacter,
    renamePropSheet: propSheets.renamePropSheet,
    renameThread: threadHistory.renameThread,
    replaceExtraCharacter: extraCharacters.replaceExtraCharacter,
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
    upscaleDirectorVideo: directorVideos.upscaleDirectorVideo,
  }
}
