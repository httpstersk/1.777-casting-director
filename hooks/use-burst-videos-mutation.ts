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
  castVariantNumbersAtom,
  effectiveImageModelAtom,
  effectivePrevizHighFidelityAtom,
  effectiveVideoModelAtom,
  enabledBurstIdsAtom,
  previzAtom,
  propSheetsAtom,
  requestCanvasFocusAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import {
  type DirectorDraftModelId,
  formatBurstVideoResolutionForModel,
  FRAME_SELECTS_CONCURRENCY,
  getBurstDurationSeconds,
  resolveBurstVideoResolutionForModel,
  resolveImageModelOption,
  resolveVideoModelOption,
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
  resolveAttempt,
  settleRun,
  UNFINISHED_ITEM_MESSAGE,
  UNFINISHED_RUN_MESSAGE,
  updateItemBy,
  useMediaUploadPersistence,
  useThreadedRuns,
  withThreadJob,
  writeThreadField,
} from "@/lib/runs"
import { createConcurrencyLimiter, getErrorMessage } from "@/lib/utils"

/** Options passed to {@link useBurstVideosMutation}. */
export interface UseBurstVideosMutationOptions {
  /** Awaits all background character sheets for the currently selected variants. */
  ensureAllSelectedSheetsReady: () => Promise<CharacterSheetResult[]>
  /** Called once a newly uploaded scene still is in place, with the value the studio now holds for it. */
  onSceneStillUploaded?: (sceneStill: string, threadId: string) => void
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
  onSceneStillUploaded,
}: UseBurstVideosMutationOptions) {
  const store = getDefaultStore()
  const burstShootingRun = useThreadedRuns()
  const { uploadAndPersist } = useMediaUploadPersistence()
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
   * Step 4: Reads the uploaded 16:9 Scene Visual Still file and persists it
   * to `public/generated/<threadId>/01-uploads/` on the local filesystem.
   */
  async function handleSceneStillUpload(file: File): Promise<void> {
    const threadId = store.get(activeThreadIdAtom)
    const sceneStill = await uploadAndPersist(file, {
      onFileName: (name) => store.set(sceneStillFileNameAtom, name),
      onImage: (image) => store.set(sceneStillImageAtom, image),
      prefix: "scene-still",
    })

    if (sceneStill) onSceneStillUploaded?.(sceneStill, threadId)
  }

  /**
   * Step 07: Synchronizes background character sheets and streams the Burst Shooting
   * Director agent (`POST /api/burst-videos`) to generate the selected 5-second bursts.
   */
  async function runBurstShooting(): Promise<void> {
    const sceneStillImage = store.get(sceneStillImageAtom)
    const selectedCastCount = store.get(castVariantNumbersAtom).length
    const requestedBurstIds = sortBurstIds(store.get(enabledBurstIdsAtom))
    if (
      !sceneStillImage ||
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
    const trimmedBrief = store.get(sceneBriefAtom).trim() || undefined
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
      previzImage,
      propSheets: includedPropSheets,
      resolution,
      sceneBrief: trimmedBrief,
      sceneStillImage,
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
        message:
          includedPropSheets.length > 0
            ? "Burst Shooting Director is reading scene still, character sheets & props…"
            : "Burst Shooting Director is reading scene still & character sheets…",
        startedAt,
        status: "directing",
      }))

      await streamBurstVideos(
        {
          burstIds: requestedBurstIds,
          characterSheets,
          previzImage,
          propSheets: includedPropSheets,
          resolution,
          sceneBrief: trimmedBrief,
          sceneStillDataUri: sceneStillImage,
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

    const resolvedSceneStill =
      burstRun.inputs?.sceneStillImage ?? store.get(sceneStillImageAtom)
    const resolvedSheets = burstRun.inputs?.characterSheets ?? []
    const resolvedPropSheets = burstRun.inputs?.propSheets ?? []

    if (!resolvedSceneStill || resolvedSheets.length === 0) return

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
        sceneStillDataUri: resolvedSceneStill,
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
    handleSceneStillUpload,
    resetBurstMutation: burstShootingRun.reset,
    retryBurstFrames,
    retryBurstVideo,
    runBurstShooting,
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
