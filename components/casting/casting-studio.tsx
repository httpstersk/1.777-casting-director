"use client"

import { useAtom } from "jotai"
import { useRef } from "react"

import { useCastingWorkflow } from "@/hooks/use-casting-workflow"
import { inspectedMediaAtom } from "@/lib/atoms"

import {
  BurstMonitorStageCard,
  BurstMonitorStageGrid,
  BurstMonitorStageRoot,
  BurstMonitorStageSceneLockBanner,
  BurstMonitorStageToolbar,
} from "./burst-monitor-stage"
import {
  CharacterSheetTrayCard,
  CharacterSheetTrayHeader,
  CharacterSheetTrayRoot,
} from "./character-sheet-tray"
import { MediaLightboxRoot } from "./media-lightbox"
import {
  SceneSetupStageBriefInput,
  SceneSetupStageDropzone,
  SceneSetupStageRoot,
  SceneSetupStageSubmitBar,
} from "./scene-setup-stage"
import {
  SelfieStageDropzone,
  SelfieStageForm,
  SelfieStageRoot,
  SelfieStageSteerInput,
} from "./selfie-stage"
import {
  StudioShellHeader,
  StudioShellMain,
  StudioShellRoot,
  StudioShellStatusFooter,
} from "./studio-shell"
import { StudioThreadsSidebar } from "./studio-threads-sidebar"
import {
  VariantGridStageActionFooter,
  VariantGridStageCard,
  VariantGridStageGrid,
  VariantGridStageIdentityBanner,
  VariantGridStageRoot,
} from "./variant-grid-stage"

/**
 * Main interactive studio workspace orchestrating all 6 steps of the
 * Face Variation Casting Director and Burst Shooting Director pipeline,
 * with IndexedDB multi-thread history in the shadcn sidebar.
 */
export function CastingStudioRoot() {
  const {
    activeThreadId,
    burstError,
    burstResult,
    burstStatusMessage,
    castingError,
    castingResult,
    characterSheetsMap,
    characterSheetsProgress,
    confirmCastAndProceedToScene,
    createNewThread,
    deleteThread,
    handleSceneStillUpload,
    handleSelfieUpload,
    isBurstLoading,
    isCastingLoading,
    isThreadsHydrated,
    openLightbox,
    renameThread,
    resetWorkflow,
    retryCharacterSheet,
    runBurstShooting,
    runCastingDirector,
    sceneBrief,
    sceneStillFileName,
    sceneStillImage,
    selectedCharacterSheets,
    selectedVariantNumbers,
    selectedVariants,
    selectThread,
    selfieFileName,
    selfieImage,
    setSceneBrief,
    setSteeringNotes,
    setWorkflowStage,
    steeringNotes,
    threads,
    toggleVariantSelection,
    workflowStage,
  } = useCastingWorkflow()

  const [inspectedMedia, setInspectedMedia] = useAtom(inspectedMediaAtom)
  const monitorGridRef = useRef<HTMLDivElement | null>(null)

  const selectedNumbersSet = new Set(selectedVariantNumbers)
  const selectedVariantsByNumber = new Map(
    selectedVariants.map((variant) => [variant.variantNumber, variant])
  )

  function handlePlayAllMonitors(): void {
    const videos = monitorGridRef.current?.querySelectorAll("video")
    if (!videos) return
    videos.forEach((video) => {
      video.currentTime = 0
      void video.play().catch(() => undefined)
    })
  }

  function handlePauseAllMonitors(): void {
    const videos = monitorGridRef.current?.querySelectorAll("video")
    if (!videos) return
    videos.forEach((video) => {
      video.pause()
    })
  }

  return (
    <StudioShellRoot
      sidebar={
        <StudioThreadsSidebar
          activeThreadId={activeThreadId}
          isHydrated={isThreadsHydrated}
          onCreateThread={createNewThread}
          onDeleteThread={deleteThread}
          onRenameThread={renameThread}
          onSelectThread={selectThread}
          threads={threads}
        />
      }
    >
      <StudioShellHeader
        characterSheetsProgress={characterSheetsProgress}
        hasBurstResult={Boolean(burstResult)}
        hasCastingResult={Boolean(castingResult)}
        onCreateThread={createNewThread}
        onReset={resetWorkflow}
        onSelectStage={setWorkflowStage}
        selectedCount={selectedVariants.length}
        stage={workflowStage}
      />

      <StudioShellMain>
        {workflowStage === "selfie" && (
          <SelfieStageRoot>
            <SelfieStageForm
              error={castingError}
              isDisabled={!selfieImage}
              isLoading={isCastingLoading}
              onSubmit={runCastingDirector}
            >
              <SelfieStageDropzone
                fileName={selfieFileName}
                isLoading={isCastingLoading}
                onUploadFile={handleSelfieUpload}
                selfieImage={selfieImage}
              />

              <SelfieStageSteerInput
                isLoading={isCastingLoading}
                onChange={setSteeringNotes}
                value={steeringNotes}
              />
            </SelfieStageForm>
          </SelfieStageRoot>
        )}

        {workflowStage === "variants" && castingResult && (
          <VariantGridStageRoot>
            <VariantGridStageIdentityBanner
              coherenceNote={castingResult.coherenceNote}
              identityAnchor={castingResult.identityAnchor}
              referenceRead={castingResult.referenceRead}
            />

            <VariantGridStageGrid>
              {castingResult.variants.map((variant) => (
                <VariantGridStageCard
                  isSelected={selectedNumbersSet.has(variant.variantNumber)}
                  key={variant.variantNumber}
                  onInspect={openLightbox}
                  onToggleSelect={toggleVariantSelection}
                  sheetEntry={characterSheetsMap[variant.variantNumber]}
                  variant={variant}
                />
              ))}
            </VariantGridStageGrid>

            <VariantGridStageActionFooter
              characterSheetsProgress={characterSheetsProgress}
              onBackToSelfie={() => setWorkflowStage("selfie")}
              onConfirmCast={confirmCastAndProceedToScene}
              selectedCount={selectedVariants.length}
            />
          </VariantGridStageRoot>
        )}

        {workflowStage === "scene" && (
          <SceneSetupStageRoot
            onBackToVariants={() => setWorkflowStage("variants")}
          >
            <CharacterSheetTrayRoot>
              <CharacterSheetTrayHeader progress={characterSheetsProgress} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {selectedCharacterSheets.map((entry, index) => {
                  const sourceVariant = selectedVariantsByNumber.get(
                    entry.variantNumber
                  )
                  return (
                    <CharacterSheetTrayCard
                      castIndex={index}
                      entry={entry}
                      key={entry.variantNumber}
                      onInspect={openLightbox}
                      onRetry={retryCharacterSheet}
                      portraitUrl={sourceVariant?.imageUrl}
                    />
                  )
                })}
              </div>
            </CharacterSheetTrayRoot>

            <div className="grid gap-8 pt-2 lg:grid-cols-[1.25fr_1fr] lg:items-start">
              <SceneSetupStageDropzone
                fileName={sceneStillFileName}
                isLoading={isBurstLoading}
                onUploadFile={handleSceneStillUpload}
                sceneStillImage={sceneStillImage}
              />

              <div className="space-y-6">
                <SceneSetupStageBriefInput
                  isLoading={isBurstLoading}
                  onChange={setSceneBrief}
                  value={sceneBrief}
                />

                <SceneSetupStageSubmitBar
                  characterSheetsProgress={characterSheetsProgress}
                  error={burstError}
                  isDisabled={!sceneStillImage || selectedVariants.length === 0}
                  isLoading={isBurstLoading}
                  onSubmit={runBurstShooting}
                  statusMessage={burstStatusMessage}
                />
              </div>
            </div>
          </SceneSetupStageRoot>
        )}

        {workflowStage === "burst" && burstResult && (
          <BurstMonitorStageRoot>
            <BurstMonitorStageToolbar
              onBackToScene={() => setWorkflowStage("scene")}
              onPauseAll={handlePauseAllMonitors}
              onPlayAll={handlePlayAllMonitors}
            />

            <BurstMonitorStageSceneLockBanner
              blockingDiagram={burstResult.blockingDiagram}
              runOrder={burstResult.runOrder}
              sceneLock={burstResult.sceneLock}
            />

            <BurstMonitorStageGrid gridRef={monitorGridRef}>
              {burstResult.bursts.map((burst) => (
                <BurstMonitorStageCard
                  burst={burst}
                  key={burst.burstId}
                  posterUrl={sceneStillImage}
                />
              ))}
            </BurstMonitorStageGrid>

            <CharacterSheetTrayRoot>
              <CharacterSheetTrayHeader progress={characterSheetsProgress} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {selectedCharacterSheets.map((entry, index) => {
                  const sourceVariant = selectedVariantsByNumber.get(
                    entry.variantNumber
                  )
                  return (
                    <CharacterSheetTrayCard
                      castIndex={index}
                      entry={entry}
                      key={entry.variantNumber}
                      onInspect={openLightbox}
                      onRetry={retryCharacterSheet}
                      portraitUrl={sourceVariant?.imageUrl}
                    />
                  )
                })}
              </div>
            </CharacterSheetTrayRoot>
          </BurstMonitorStageRoot>
        )}
      </StudioShellMain>

      <StudioShellStatusFooter
        characterSheetsProgress={characterSheetsProgress}
        selectedCount={selectedVariants.length}
      />

      <MediaLightboxRoot
        media={inspectedMedia}
        onClose={() => setInspectedMedia(null)}
      />
    </StudioShellRoot>
  )
}
