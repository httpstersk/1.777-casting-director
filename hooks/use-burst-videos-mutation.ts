"use client"

import { getDefaultStore, useAtom, useAtomValue, useSetAtom } from "jotai"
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
  enabledBurstIdsAtom,
  imageModelAtom,
  isThreadsHydratedAtom,
  previzAtom,
  requestCanvasFocusAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  videoModelAtom,
} from "@/lib/atoms"
import {
  BURST_VIDEO_DURATION_SECONDS,
  type DirectorDraftModelId,
  formatBurstVideoResolutionForModel,
  FRAME_SELECTS_CONCURRENCY,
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
  PropSheet,
} from "@/lib/pipeline/types"
import {
  beginThreadJob,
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
  writeThreadField,
} from "@/lib/runs"
import { createConcurrencyLimiter, getErrorMessage } from "@/lib/utils"

/** Options passed to {@link useBurstVideosMutation}. */
export interface UseBurstVideosMutationOptions {
  /** Awaits all background character sheets for the currently selected variants. */
  ensureAllSelectedSheetsReady: () => Promise<CharacterSheetResult[]>
  /** Called once a newly uploaded scene still is in place, with the value the studio now holds for it. */
  onSceneStillUploaded?: (sceneStill: string, threadId: string) => void
  /** Prop sheets from Step 02; only those with `isIncluded` are sent. */
  propSheets: readonly PropSheet[]
  /** Total number of cast members (selected variants, additional characters, and uploaded sheets). */
  selectedCastCount: number
}

/**
 * Custom hook managing Step 4 (Scene Visual Still upload + optional brief) and
 * Step 07 (Streaming Burst Shooting Director run + per-clip regeneration).
 * Persists uploaded 16:9 scene stills to `public/generated/uploads/` on disk.
 */
export function useBurstVideosMutation({
  ensureAllSelectedSheetsReady,
  onSceneStillUploaded,
  propSheets,
  selectedCastCount,
}: UseBurstVideosMutationOptions) {
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const isThreadsHydrated = useAtomValue(isThreadsHydratedAtom)
  const [sceneStillImage, setSceneStillImage] = useAtom(sceneStillImageAtom)
  const [sceneStillFileName, setSceneStillFileName] = useAtom(
    sceneStillFileNameAtom
  )
  const [sceneBrief, setSceneBrief] = useAtom(sceneBriefAtom)
  const [burstRun, setBurstRun] = useAtom(burstRunAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const burstShootingRun = useThreadedRuns()
  const { uploadAndPersist } = useMediaUploadPersistence(
    activeThreadId,
    isThreadsHydrated
  )
  const runSelectsRef = useRef(
    createConcurrencyLimiter(FRAME_SELECTS_CONCURRENCY)
  )

  /**
   * Runs the Frame Selects Editor (`POST /api/burst-frames`) on a ready burst
   * clip and writes every distinct select into the owning thread's
   * `burstRun.selects`. Results are dropped if the burst's `videoUrl` changed
   * while the request was in flight; a thread switch does not stop them.
   */
  async function pickBurstFrames(
    threadId: string,
    burst: BurstVideoResultItem,
    characterSheets: readonly BurstCharacterSheetRef[]
  ): Promise<void> {
    const { burstId } = burst
    const videoUrl = getBurstPlaybackUrl(burst)
    if (!isBurstReady(burst) || !videoUrl) return
    const endJob = beginThreadJob(threadId)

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

    try {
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
    } finally {
      endJob()
    }
  }

  /** Re-runs the Frame Selects Editor for a single ready burst clip. */
  async function retryBurstFrames(burstId: BurstId): Promise<void> {
    const target = burstRun?.bursts.find((item) => item.burstId === burstId)
    if (!target) return
    if (burstRun?.selects?.[burstId]?.status === "generating") return
    await pickBurstFrames(
      activeThreadId,
      target,
      burstRun?.inputs?.characterSheets ?? []
    )
  }

  /**
   * Step 4: Reads the uploaded 16:9 Scene Visual Still file and persists it
   * to `public/generated/<threadId>/01-uploads/` on the local filesystem, then
   * hands the final value (the persisted URL, or the data URI if persisting
   * failed) to `onSceneStillUploaded`.
   */
  async function handleSceneStillUpload(file: File): Promise<void> {
    const sceneStill = await uploadAndPersist(file, {
      onFileName: setSceneStillFileName,
      onImage: setSceneStillImage,
      prefix: "scene-still",
    })

    if (sceneStill) onSceneStillUploaded?.(sceneStill, activeThreadId)
  }

  const isBurstLoading = isRunInFlight(burstRun)

  /**
   * Step 07: Synchronizes background character sheets and streams the Burst Shooting
   * Director agent (`POST /api/burst-videos`) to generate the selected 5-second Seedance 2.5 bursts,
   * passing along any Step 05 props that are switched on and the Step 06 blocking frame when it is turned on.
   */
  async function runBurstShooting(): Promise<void> {
    const requestedBurstIds = sortBurstIds(
      getDefaultStore().get(enabledBurstIdsAtom)
    )
    if (
      !sceneStillImage ||
      selectedCastCount === 0 ||
      isBurstLoading ||
      requestedBurstIds.length === 0
    ) {
      return
    }

    const threadId = activeThreadId
    const controller = burstShootingRun.start(threadId)
    const endJob = beginThreadJob(threadId)

    // Computed before the `try` because the React Compiler cannot compile
    // conditional expressions directly inside a try/catch block.
    const includedPropSheets = propSheets
      .filter((prop) => prop.isIncluded)
      .map((prop) => ({
        imageUrl: prop.imageUrl,
        label: prop.label.trim() || "Prop",
      }))
    const trimmedBrief = sceneBrief.trim() || undefined
    const store = getDefaultStore()
    const videoModel = store.get(videoModelAtom)
    const videoModelOption = resolveVideoModelOption(videoModel)
    const resolution = resolveBurstVideoResolutionForModel(
      store.get(burstResolutionAtom),
      videoModel
    )
    const previz = store.get(previzAtom)
    const previzImage =
      previz?.useInBursts && previz.snapshotUrl ? previz.snapshotUrl : undefined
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
    setBurstRun({
      bursts: [],
      inputs: {
        ...baseInputs,
        characterSheets: [],
      },
      message: `Synchronizing background ${resolveImageModelOption(store.get(imageModelAtom)).longLabel} character sheets…`,
      startedAt,
      status: "waiting",
    })

    requestCanvasFocus({ reason: "auto", stepId: "bursts" })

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
            const resolutionLabel = formatBurstVideoResolutionForModel(
              resolution,
              videoModel
            )
            writeThreadField(threadId, "burstRun", (prev) => ({
              bursts: event.bursts.map((spec) => ({
                ...spec,
                durationSeconds: BURST_VIDEO_DURATION_SECONDS,
                resolution,
                startedAt: clipStart,
                status: "generating",
                videoModel,
              })),
              inputs: prev?.inputs ?? inputs,
              message: `Rendering ${plannedCount} × ${BURST_VIDEO_DURATION_SECONDS}s ${videoModelOption.longLabel} ${resolutionLabel} ${plannedCount === 1 ? "burst" : "bursts in parallel"}…`,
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
    } finally {
      endJob()
    }
  }

  /**
   * Regenerates a single 5-second burst clip in place from its stored specification.
   */
  async function retryBurstVideo(burstId: BurstId): Promise<void> {
    if (!burstRun) return
    const target = burstRun.bursts.find((item) => item.burstId === burstId)
    if (!target || target.status === "generating") return

    const resolvedSceneStill =
      burstRun.inputs?.sceneStillImage ?? sceneStillImage
    const resolvedSheets = burstRun.inputs?.characterSheets ?? []
    const resolvedPropSheets = burstRun.inputs?.propSheets ?? []

    if (!resolvedSceneStill || resolvedSheets.length === 0) return

    const threadId = activeThreadId
    const store = getDefaultStore()
    const videoModel = store.get(videoModelAtom)
    const resolution = resolveBurstVideoResolutionForModel(
      store.get(burstResolutionAtom),
      videoModel
    )
    const endJob = beginThreadJob(threadId)
    const startedAt = Date.now()
    setBurstRun((prev) => {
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
    } finally {
      endJob()
    }
  }

  /**
   * Completes a finished 480p burst draft at 1080p from its fal `draft_id` and
   * stores the result beside the 480p draft, which keeps playing until the
   * 1080p clip lands.
   */
  async function upscaleBurstVideo(burstId: BurstId): Promise<void> {
    const target = burstRun?.bursts.find((item) => item.burstId === burstId)
    if (!canUpscaleDraftAsset(target)) return

    const threadId = activeThreadId
    const endJob = beginThreadJob(threadId)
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

    // A clip regeneration or upscale retry can supersede this attempt.
    const isStillSameDraft = (item: BurstVideoResultItem) =>
      item.draftId === draftId && item.upscaleStartedAt === startedAt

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
    } finally {
      endJob()
    }
  }

  return {
    burstError: burstRun?.status === "error" ? (burstRun.error ?? null) : null,
    burstRun,
    burstStatusMessage: burstRun?.message ?? null,
    handleSceneStillUpload,
    isBurstLoading,
    resetBurstMutation: burstShootingRun.reset,
    retryBurstFrames,
    retryBurstVideo,
    runBurstShooting,
    sceneBrief,
    sceneStillFileName,
    sceneStillImage,
    setSceneBrief,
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
