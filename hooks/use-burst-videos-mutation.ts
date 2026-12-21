"use client"

import { getDefaultStore } from "jotai"
import { useRef } from "react"

import {
  fetchBurstVideoUpscale,
  regenerateBurstVideo,
  selectBurstFrames,
  streamBurstVideos,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstResolutionAtom,
  burstRunAtom,
  cameraLookLineAtom,
  castVariantNumbersAtom,
  effectiveImageModelAtom,
  effectivePrevizHighFidelityAtom,
  effectiveVideoModelAtom,
  enabledBurstIdsAtom,
  isThreadsHydratedAtom,
  previzAtom,
  propSheetsAtom,
  requestCanvasFocusAtom,
  sceneBriefAtom,
  sceneDirectorNotesAtom,
  sceneImagesAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  sceneStyleBlendAtom,
  sceneStyleRolesAtom,
} from "@/lib/atoms"
import {
  type DirectorDraftModelId,
  formatBurstVideoResolutionForModel,
  FRAME_SELECTS_CONCURRENCY,
  getBurstDurationSeconds,
  isSceneDigestBurst,
  MAX_SCENE_IMAGES,
  resolveBurstVideoResolutionForModel,
  resolveImageModelOption,
  resolveVideoModelOption,
  SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH,
  SCENE_STYLE_BLEND_MAX_LENGTH,
  sortBurstIds,
} from "@/lib/pipeline/constants"
import type {
  BurstCharacterSheetRef,
  BurstFrameSet,
  BurstId,
  BurstRun,
  BurstVideoResultItem,
  CharacterSheetResult,
} from "@/lib/pipeline/types"
import { isPrevizSnapshotCurrent } from "@/lib/previz/machine"
import { getPrevizSnapshotKey } from "@/lib/previz/snapshot"
import {
  canUpscaleDraftAsset,
  clearDraftUpscale,
  failPendingItems,
  getBurstPlaybackUrl,
  isBurstReady,
  isRunInFlight,
  markError,
  markGenerating,
  markUpscaleError,
  markUpscaleGenerating,
  markUpscaleReady,
  persistDataUriAndApply,
  readCappedImageUploads,
  replaceFirstMediaMatch,
  resolveAttempt,
  settleRun,
  UNFINISHED_ITEM_MESSAGE,
  UNFINISHED_RUN_MESSAGE,
  updateItemBy,
  useThreadedRuns,
  withThreadJob,
  writeThreadField,
} from "@/lib/runs"
import {
  createConcurrencyLimiter,
  getErrorMessage,
  readFileAsDataUri,
} from "@/lib/utils"

/** Options passed to {@link useBurstVideosMutation}. */
export interface UseBurstVideosMutationOptions {
  /** Awaits all background character sheets for the currently selected variants. */
  ensureAllSelectedSheetsReady: () => Promise<CharacterSheetResult[]>
  /** Aborts any in-flight scene analysis (called on manual style-blend edits). */
  onCancelSceneAnalysis?: () => void
  /** Called whenever the ordered scene image list changes (1 still or 2–6 mood board refs). */
  onSceneImagesChanged?: (sceneImages: readonly string[], threadId: string) => void
}

/**
 * Custom hook managing Step 4 (Scene Visual Still upload + optional brief) and
 * Step 07 (Streaming Burst Shooting Director run + per-clip regeneration).
 *
 * Reads all studio atoms lazily via `getDefaultStore()` so callers never re-render
 * on keystrokes or streaming chunks.
 */
export function useBurstVideosMutation({
  ensureAllSelectedSheetsReady,
  onCancelSceneAnalysis,
  onSceneImagesChanged,
}: UseBurstVideosMutationOptions) {
  const store = getDefaultStore()
  const burstShootingRun = useThreadedRuns()
  const runSelectsRef = useRef(
    createConcurrencyLimiter(FRAME_SELECTS_CONCURRENCY)
  )

  /**
   * Runs the Frame Selects Editor (`POST /api/burst-frames`) on a ready burst
   * clip and writes every distinct select into the owning thread's
   * `burstRun.selects`.
   */
  async function pickBurstFrames(
    threadId: string,
    burst: BurstVideoResultItem,
    characterSheets: readonly BurstCharacterSheetRef[]
  ): Promise<void> {
    const { burstId } = burst
    const videoUrl = getBurstPlaybackUrl(burst)
    if (!isBurstReady(burst) || !videoUrl) return

    writeThreadField(threadId, "burstRun", (prev) => {
      if (!prev) return prev
      const current = prev.bursts.find((item) => item.burstId === burstId)
      if (getBurstPlaybackUrl(current) !== videoUrl) return prev
      return withBurstSelects(prev, {
        burstId,
        frames: [],
        sourceVideoUrl: videoUrl,
        status: "generating",
      })
    })

    await withThreadJob(threadId, async () => {
      const result = await runSelectsRef
        .current(() =>
          selectBurstFrames({
            burst: {
              burstId,
              grammar: burst.grammar,
              prompt: burst.prompt,
              title: burst.title,
            },
            characterSheets,
            threadId,
            videoUrl,
          })
        )
        .catch((error): BurstFrameSet => ({
          burstId,
          error: getErrorMessage(error, "Frame selection failed."),
          frames: [],
          sourceVideoUrl: videoUrl,
          status: "error",
        }))

      writeThreadField(threadId, "burstRun", (prev) => {
        if (!prev) return prev
        const current = prev.bursts.find((item) => item.burstId === burstId)
        if (getBurstPlaybackUrl(current) !== videoUrl) return prev
        return withBurstSelects(prev, result)
      })
    })
  }

  /** Re-runs the Frame Selects Editor for a single ready burst clip. */
  async function retryBurstFrames(burstId: BurstId): Promise<void> {
    const burstRun = store.get(burstRunAtom)
    const target = burstRun?.bursts.find((item) => item.burstId === burstId)
    if (!target) return
    if (burstRun?.selects?.[burstId]?.status === "generating") return
    await pickBurstFrames(
      store.get(activeThreadIdAtom),
      target,
      burstRun?.inputs?.characterSheets ?? []
    )
  }

  /**
   * Step 6: Appends up to {@link MAX_SCENE_IMAGES} scene images (1 location
   * still or 2–6 mood board style refs), persists each under
   * `public/generated/<threadId>/01-uploads/`, and triggers scene analysis.
   */
  async function addSceneImages(files: readonly File[]): Promise<void> {
    const threadId = store.get(activeThreadIdAtom)
    const isHydrated = store.get(isThreadsHydratedAtom)
    const existingCount = store.get(sceneImagesAtom).length
    const uploads = await readCappedImageUploads(
      files,
      existingCount,
      MAX_SCENE_IMAGES
    )
    if (uploads.length === 0 || store.get(activeThreadIdAtom) !== threadId) {
      return
    }

    if (store.get(sceneImagesAtom).length === 0 && uploads[0]) {
      store.set(sceneStillFileNameAtom, uploads[0].fileName)
    }

    const addedDataUris = uploads.map((upload) => upload.dataUri)
    store.set(sceneImagesAtom, (prev) =>
      [...prev, ...addedDataUris].slice(0, MAX_SCENE_IMAGES)
    )

    await Promise.all(
      addedDataUris.map((dataUri) =>
        persistDataUriAndApply({
          activeThreadId: threadId,
          dataUri,
          isThreadsHydrated: isHydrated,
          onPersisted: (url) =>
            store.set(sceneImagesAtom, (prev) =>
              replaceFirstMediaMatch(prev, dataUri, url)
            ),
          prefix: "scene-still",
        })
      )
    )

    if (store.get(activeThreadIdAtom) !== threadId) return
    onSceneImagesChanged?.(store.get(sceneImagesAtom), threadId)
  }

  /**
   * Step 6: Replaces the scene image at `index` (or uploads as primary when
   * empty), persists it, and re-runs scene analysis.
   */
  async function replaceSceneImage(index: number, file: File): Promise<void> {
    if (!file.type.startsWith("image/")) return
    const threadId = store.get(activeThreadIdAtom)
    const isHydrated = store.get(isThreadsHydratedAtom)
    const dataUri = await readFileAsDataUri(file)
    if (store.get(activeThreadIdAtom) !== threadId) return

    if (index === 0 || store.get(sceneImagesAtom).length === 0) {
      store.set(sceneStillFileNameAtom, file.name)
    }

    store.set(sceneImagesAtom, (prev) => {
      if (prev.length === 0) return [dataUri]
      const targetIndex = Math.min(Math.max(0, index), prev.length - 1)
      const next = [...prev]
      next[targetIndex] = dataUri
      return next
    })

    await persistDataUriAndApply({
      activeThreadId: threadId,
      dataUri,
      isThreadsHydrated: isHydrated,
      onPersisted: (url) =>
        store.set(sceneImagesAtom, (prev) =>
          replaceFirstMediaMatch(prev, dataUri, url)
        ),
      prefix: "scene-still",
    })

    if (store.get(activeThreadIdAtom) !== threadId) return
    onSceneImagesChanged?.(store.get(sceneImagesAtom), threadId)
  }

  /** Step 6: Removes one scene image; clears filename when none remain and re-runs analysis for the updated set. */
  function removeSceneImage(index: number): void {
    const threadId = store.get(activeThreadIdAtom)
    let nextImages: string[] = []
    store.set(sceneImagesAtom, (prev) => {
      nextImages = prev.filter((_, i) => i !== index)
      if (nextImages.length === 0) store.set(sceneStillFileNameAtom, null)
      if (nextImages.length < 2) {
        store.set(sceneStyleBlendAtom, "")
        store.set(sceneStyleRolesAtom, [])
      }
      return nextImages
    })
    onSceneImagesChanged?.(nextImages, threadId)
  }

  /** Step 6: Promotes a mood board image to primary (index `0`, used for single-frame fallbacks & posters). */
  function setPrimarySceneImage(index: number): void {
    const threadId = store.get(activeThreadIdAtom)
    let nextImages: string[] | null = null
    store.set(sceneImagesAtom, (prev) => {
      if (index <= 0 || index >= prev.length) return prev
      const picked = prev[index]!
      nextImages = [picked, ...prev.slice(0, index), ...prev.slice(index + 1)]
      return nextImages
    })
    if (nextImages) {
      onSceneImagesChanged?.(nextImages, threadId)
    }
  }

  /** Step 6: Manually edits the mood board style blend, cancelling any in-flight auto-fill. */
  function setSceneStyleBlend(value: string): void {
    onCancelSceneAnalysis?.()
    store.set(sceneStyleBlendAtom, value.slice(0, SCENE_STYLE_BLEND_MAX_LENGTH))
  }

  /** Single-file wrapper preserved for backward compatibility. */
  async function handleSceneStillUpload(file: File): Promise<void> {
    await addSceneImages([file])
  }

  /**
   * Step 07: Synchronizes background character sheets and streams the Burst Shooting
   * Director agent (`POST /api/burst-videos`) to generate the selected 5-second bursts.
   */
  async function runBurstShooting(): Promise<void> {
    const sceneImages = store.get(sceneImagesAtom)
    const sceneStillImage = sceneImages[0] ?? null
    const selectedCastCount = store.get(castVariantNumbersAtom).length
    const requestedBurstIds = sortBurstIds(store.get(enabledBurstIdsAtom))
    const trimmedBrief = store.get(sceneBriefAtom).trim() || undefined
    const requiresSceneStill = requestedBurstIds.some(
      (id) => !isSceneDigestBurst(id)
    )
    if (
      (requiresSceneStill && !sceneStillImage) ||
      (!sceneStillImage && !trimmedBrief) ||
      selectedCastCount === 0 ||
      isRunInFlight(store.get(burstRunAtom)) ||
      requestedBurstIds.length === 0
    ) {
      return
    }

    const threadId = store.get(activeThreadIdAtom)
    const controller = burstShootingRun.start(threadId)

    const includedPropSheets = store
      .get(propSheetsAtom)
      .filter((prop) => prop.isIncluded)
      .map((prop) => ({
        imageUrl: prop.imageUrl,
        label: prop.label.trim() || "Prop",
      }))
    const runSceneImages = [...sceneImages]
    const trimmedStyleBlend =
      runSceneImages.length > 1
        ? store.get(sceneStyleBlendAtom).trim() || undefined
        : undefined
    const trimmedCameraLookLine =
      store.get(cameraLookLineAtom).trim() || undefined
    const trimmedDirectorNotes =
      store
        .get(sceneDirectorNotesAtom)
        .trim()
        .slice(0, SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH)
        .trim() || undefined
    const videoModel = store.get(effectiveVideoModelAtom)
    const videoModelOption = resolveVideoModelOption(videoModel)
    const resolution = resolveBurstVideoResolutionForModel(
      store.get(burstResolutionAtom),
      videoModel
    )
    const previz = store.get(previzAtom)
    const previzSnapshotKey = getPrevizSnapshotKey(
      previz,
      store.get(effectivePrevizHighFidelityAtom)
    )
    const previzImage =
      previz?.useInBursts && isPrevizSnapshotCurrent(previz, previzSnapshotKey)
        ? previz.snapshotUrl
        : undefined
    const baseInputs = {
      burstIds: requestedBurstIds,
      cameraLookLine: trimmedCameraLookLine,
      previzImage,
      propSheets: includedPropSheets,
      resolution,
      sceneBrief: trimmedBrief,
      sceneDirectorNotes: trimmedDirectorNotes,
      sceneStillImage: sceneStillImage ?? undefined,
      sceneStillImages: runSceneImages.length > 0 ? runSceneImages : undefined,
      sceneStyleBlend: trimmedStyleBlend,
      videoModel,
    }

    const startedAt = Date.now()
    store.set(burstRunAtom, {
      bursts: [],
      inputs: {
        ...baseInputs,
        characterSheets: [],
      },
      message: `Synchronizing background ${resolveImageModelOption(store.get(effectiveImageModelAtom)).longLabel} character sheets…`,
      startedAt,
      status: "waiting",
    })

    store.set(requestCanvasFocusAtom, { reason: "auto", stepId: "bursts" })

    await withThreadJob(threadId, async () => {
      try {
        const resolvedSheets = await ensureAllSelectedSheetsReady()
      if (controller.signal.aborted) return

      assertAllSheetsResolved(resolvedSheets.length, selectedCastCount)

      const characterSheets = resolvedSheets.map((sheet) => ({
        label: sheet.label,
        sheetImageUrl: sheet.sheetImageUrl,
        variantNumber: sheet.variantNumber,
      }))

      const inputs = {
        ...baseInputs,
        characterSheets,
      }

      writeThreadField(threadId, "burstRun", () => ({
        bursts: [],
        inputs,
        message: !requiresSceneStill
          ? "Preparing 30s Scene Digest prompt and references…"
          : runSceneImages.length > 1
            ? includedPropSheets.length > 0
              ? `Burst Shooting Director is blending ${runSceneImages.length} mood board refs with character sheets & props…`
              : `Burst Shooting Director is blending ${runSceneImages.length} mood board refs with character sheets…`
            : includedPropSheets.length > 0
              ? "Burst Shooting Director is reading scene still, character sheets & props…"
              : "Burst Shooting Director is reading scene still & character sheets…",
        startedAt,
        status: "directing",
      }))

      await streamBurstVideos(
        {
          burstIds: requestedBurstIds,
          cameraLookLine: trimmedCameraLookLine,
          characterSheets,
          previzImage,
          propSheets: includedPropSheets,
          resolution,
          sceneBrief: trimmedBrief,
          sceneDirectorNotes: trimmedDirectorNotes,
          sceneStillDataUri: sceneStillImage ?? undefined,
          sceneStillDataUris:
            runSceneImages.length > 0 ? runSceneImages : undefined,
          sceneStyleBlend: trimmedStyleBlend,
          threadId,
          videoModel,
        },
        (event) => {
          if (controller.signal.aborted) return

          if (event.type === "status") {
            writeThreadField(threadId, "burstRun", (prev) =>
              prev ? { ...prev, message: event.message } : prev
            )
            return
          }

          if (event.type === "burst.plan") {
            const clipStart = Date.now()
            const plannedCount = event.bursts.length
            const durations = Array.from(
              new Set(
                event.bursts.map((spec) =>
                  getBurstDurationSeconds(spec.burstId)
                )
              )
            )
            const durationLabel =
              durations.length === 1 ? `${durations[0]}s` : `${durations.join("s/")}s`
            const resolutionLabel = formatBurstVideoResolutionForModel(
              resolution,
              videoModel
            )
            writeThreadField(threadId, "burstRun", (prev) => ({
              bursts: event.bursts.map((spec) => ({
                ...spec,
                durationSeconds: getBurstDurationSeconds(spec.burstId),
                resolution,
                startedAt: clipStart,
                status: "generating",
                videoModel,
              })),
              inputs: prev?.inputs ?? inputs,
              message: `Rendering ${plannedCount} × ${durationLabel} ${videoModelOption.longLabel} ${resolutionLabel} ${plannedCount === 1 ? "burst" : "bursts in parallel"}…`,
              startedAt: prev?.startedAt ?? startedAt,
              status: "generating",
            }))
            return
          }

          if (event.type === "burst.video") {
            writeThreadField(threadId, "burstRun", (prev) => {
              if (!prev) return prev
              return {
                ...prev,
                bursts: updateItemBy(
                  prev.bursts,
                  (item) => item.burstId,
                  event.burst.burstId,
                  () => event.burst
                ),
              }
            })
            void pickBurstFrames(threadId, event.burst, characterSheets)
            return
          }

          if (event.type === "done") {
            writeThreadField(threadId, "burstRun", (prev) =>
              prev
                ? {
                    ...prev,
                    bursts: failPendingItems(
                      prev.bursts,
                      UNFINISHED_ITEM_MESSAGE
                    ),
                    message: undefined,
                    status: "done",
                  }
                : prev
            )
          }
        },
        controller.signal
      )
      if (controller.signal.aborted) return

      // A stream that closes without `done` or `error` must not leave the run spinning.
      writeThreadField(threadId, "burstRun", (prev) => {
        if (!prev || !isRunInFlight(prev)) return prev
        const { error, items, status } = settleRun(
          prev.bursts,
          UNFINISHED_RUN_MESSAGE
        )
        return { ...prev, bursts: items, error, message: undefined, status }
      })
    } catch (error) {
      if (controller.signal.aborted) return
      const message = getErrorMessage(error, "Burst Shooting Director failed.")

      writeThreadField(threadId, "burstRun", (prev) => ({
        bursts: failPendingItems(prev?.bursts ?? [], message),
        error: message,
        inputs: prev?.inputs,
        status: "error",
      }))
      }
    })
  }

  /**
   * Regenerates a single 5-second burst clip in place from its stored specification.
   */
  async function retryBurstVideo(burstId: BurstId): Promise<void> {
    const burstRun = store.get(burstRunAtom)
    if (!burstRun) return
    const target = burstRun.bursts.find((item) => item.burstId === burstId)
    if (!target || target.status === "generating") return

    const resolvedSceneImages =
      burstRun.inputs?.sceneStillImages &&
      burstRun.inputs.sceneStillImages.length > 0
        ? burstRun.inputs.sceneStillImages
        : burstRun.inputs?.sceneStillImage
          ? [burstRun.inputs.sceneStillImage]
          : isSceneDigestBurst(burstId)
            ? []
            : store.get(sceneImagesAtom)
    const resolvedSceneStill = resolvedSceneImages[0] ?? null
    const resolvedSheets = burstRun.inputs?.characterSheets ?? []
    const resolvedPropSheets = burstRun.inputs?.propSheets ?? []
    const requiresSceneStill = !isSceneDigestBurst(burstId)

    if ((requiresSceneStill && !resolvedSceneStill) || resolvedSheets.length === 0) {
      return
    }

    const threadId = store.get(activeThreadIdAtom)
    const videoModel = store.get(effectiveVideoModelAtom)
    const resolution = resolveBurstVideoResolutionForModel(
      store.get(burstResolutionAtom),
      videoModel
    )
    const startedAt = Date.now()
    store.set(burstRunAtom, (prev) => {
      if (!prev) return prev
      return {
        ...withoutBurstSelects(prev, burstId),
        bursts: updateItemBy(
          prev.bursts,
          (item) => item.burstId,
          burstId,
          (item) => ({
            ...markGenerating(clearDraftUpscale(item), startedAt),
            resolution,
            videoModel,
          })
        ),
      }
    })

    await withThreadJob(threadId, async () => {
      try {
        const refreshed = await regenerateBurstVideo({
        burst: {
          burstId: target.burstId,
          grammar: target.grammar,
          prompt: target.prompt,
          title: target.title,
        },
        characterSheets: resolvedSheets,
        previzImage: burstRun.inputs?.previzImage,
        propSheets: resolvedPropSheets,
        resolution,
        sceneStillDataUri: resolvedSceneStill ?? undefined,
        sceneStillDataUris:
          resolvedSceneImages.length > 0 ? resolvedSceneImages : undefined,
        threadId,
        videoModel,
      })

      writeThreadField(threadId, "burstRun", (prev) => {
        if (!prev) return prev
        return {
          ...prev,
          bursts: updateItemBy(
            prev.bursts,
            (item) => item.burstId,
            burstId,
            (item) => resolveAttempt(item, startedAt, () => refreshed)
          ),
        }
      })
      void pickBurstFrames(threadId, refreshed, resolvedSheets)
    } catch (error) {
      const message = getErrorMessage(error, "Burst regeneration failed.")

      writeThreadField(threadId, "burstRun", (prev) => {
        if (!prev) return prev
        return {
          ...prev,
          bursts: updateItemBy(
            prev.bursts,
            (item) => item.burstId,
            burstId,
            (item) =>
              resolveAttempt(item, startedAt, () => markError(item, message))
          ),
        }
      })
      }
    })
  }

  /**
   * Completes a finished 480p burst draft at 1080p from its fal `draft_id`.
   */
  async function upscaleBurstVideo(burstId: BurstId): Promise<void> {
    const burstRun = store.get(burstRunAtom)
    const target = burstRun?.bursts.find((item) => item.burstId === burstId)
    if (!canUpscaleDraftAsset(target)) return

    const threadId = store.get(activeThreadIdAtom)
    const { draftId, draftModelId } = target
    const startedAt = Date.now()

    writeThreadField(threadId, "burstRun", (prev) => {
      if (!prev) return prev
      return {
        ...prev,
        bursts: updateItemBy(
          prev.bursts,
          (item) => item.burstId,
          burstId,
          (item) => markUpscaleGenerating(item, startedAt)
        ),
      }
    })

    const isStillSameDraft = (item: BurstVideoResultItem) =>
      item.draftId === draftId && item.upscaleStartedAt === startedAt

    await withThreadJob(threadId, async () => {
      try {
        const { videoUrl } = await fetchBurstVideoUpscale({
        burstId,
        draftId,
        draftModelId: draftModelId as DirectorDraftModelId,
        threadId,
      })

      writeThreadField(threadId, "burstRun", (prev) => {
        if (!prev) return prev
        return {
          ...prev,
          bursts: updateItemBy(
            prev.bursts,
            (item) => item.burstId,
            burstId,
            (item) =>
              isStillSameDraft(item) ? markUpscaleReady(item, videoUrl) : item
          ),
        }
      })
    } catch (error) {
      const message = getErrorMessage(error, "Burst 1080p upscale failed.")

      writeThreadField(threadId, "burstRun", (prev) => {
        if (!prev) return prev
        return {
          ...prev,
          bursts: updateItemBy(
            prev.bursts,
            (item) => item.burstId,
            burstId,
            (item) =>
              isStillSameDraft(item) ? markUpscaleError(item, message) : item
          ),
        }
      })
      }
    })
  }

  return {
    addSceneImages,
    handleSceneStillUpload,
    removeSceneImage,
    replaceSceneImage,
    resetBurstMutation: burstShootingRun.reset,
    retryBurstFrames,
    retryBurstVideo,
    runBurstShooting,
    setPrimarySceneImage,
    setSceneStyleBlend,
    upscaleBurstVideo,
  }
}

function assertAllSheetsResolved(resolvedCount: number, expectedCount: number) {
  if (resolvedCount !== expectedCount) {
    throw new Error(
      "One or more character sheets failed to generate. Retry the failed sheet in Group 04."
    )
  }
}

function withBurstSelects(run: BurstRun, set: BurstFrameSet): BurstRun {
  return {
    ...run,
    selects: { ...run.selects, [set.burstId]: set },
  }
}

function withoutBurstSelects(run: BurstRun, burstId: BurstId): BurstRun {
  if (!run.selects?.[burstId]) return run
  const selects = { ...run.selects }
  delete selects[burstId]
  return { ...run, selects }
}
