"use client"

import { getDefaultStore } from "jotai"

import {
  fetchDirectorVideoUpscale,
  regenerateDirectorVideo,
  streamDirectorVideos,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  cameraLookLineAtom,
  characterPerformanceNotesAtom,
  characterVideoSheetsAtom,
  characterVoiceAccentsAtom,
  characterVoicesAtom,
  directorBriefAtom,
  directorChatAtom,
  directorChatOpenAtom,
  directorDurationAtom,
  directorFramesAtom,
  directorPromptsOnlyAtom,
  directorRunAtom,
  directorTakesAtom,
  effectiveDirectorTechniqueAtom,
  effectiveVideoModelAtom,
  isStoryboardDisabledAtom,
  requestCanvasFocusAtom,
  shotListAtom,
  toggleDirectorFrameAtom,
} from "@/lib/atoms"
import { dismissPendingProposal } from "@/lib/director/proposal-machine"
import {
  type DirectorDraftModelId,
  resolveVideoModelOption,
  SHOT_MIN_DURATION_SECONDS,
} from "@/lib/pipeline/constants"
import type {
  BurstCharacterSheetRef,
  DirectorRunInputs,
  DirectorVariationNumber,
  DirectorVideoResultItem,
  ShotListItem,
} from "@/lib/pipeline/types"
import {
  canUpscaleDraftAsset,
  clearDraftUpscale,
  failPendingItems,
  isActiveThread,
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
  useThreadedRuns,
  withThreadJob,
  writeThreadField,
} from "@/lib/runs"
import { getErrorMessage } from "@/lib/utils"
import { withCastVoices } from "@/lib/utils/cast-selectors"

/** Camera note used when the user leaves a shot's camera field empty. */
const DEFAULT_SHOT_CAMERA = "Locked frame composed to fit the action"

/**
 * Prepares the user's shot list for the Director: drops shots with no action
 * and keeps every duration at the minimum the Director accepts. Returns
 * `undefined` when nothing usable is left, so the multi-shot cut plans itself.
 */
function toDirectorShotList(
  shots: readonly ShotListItem[],
  frameUrls: readonly string[],
  sheetCount: number
) {
  const usable = shots
    .filter((shot) => shot.action.trim())
    .map((shot) => {
      const stillIndex = shot.frameUrl ? frameUrls.indexOf(shot.frameUrl) : -1
      return {
        referenceImage:
          stillIndex >= 0 ? sheetCount + stillIndex + 1 : undefined,
        shot,
      }
    })
    .map(({ referenceImage, shot }) => ({
      referenceImage,
      action: shot.action.trim(),
      camera: shot.camera.trim() || DEFAULT_SHOT_CAMERA,
      dialogue: shot.dialogue.trim(),
      durationSeconds: Math.max(
        SHOT_MIN_DURATION_SECONDS,
        Math.round(shot.durationSeconds)
      ),
    }))
  return usable.length > 0 ? usable : undefined
}

const NO_CHARACTER_SHEETS: readonly BurstCharacterSheetRef[] = []

/**
 * Custom hook managing Step 10 (Epic Director): the streaming Epic Director run
 * (`POST /api/director-videos`), per-draft regeneration, and one-click 1080p
 * completion of a finished draft (`POST /api/director-videos/upscale`).
 *
 * Reads all studio atoms lazily via `getDefaultStore()` so callers never re-render
 * on keystrokes or streaming chunks.
 */
export function useDirectorVideosMutation() {
  const store = getDefaultStore()
  const directorRunControl = useThreadedRuns()

  /**
   * A new run replaces Take 1, so takes from the old drafts go away. The chat
   * stays, with a note, and any proposal still waiting is dismissed because it
   * was written for the old drafts.
   */
  function startFreshChatTakes(startedAt: number): void {
    store.set(directorTakesAtom, [])
    if (store.get(directorChatAtom).length === 0) return

    store.set(directorChatAtom, (prev) => [
      ...prev.map(dismissPendingProposal),
      {
        createdAt: startedAt,
        id: crypto.randomUUID(),
        role: "note" as const,
        text: "New director run. Take 1 is now the new drafts and earlier takes are cleared.",
      },
    ])
  }

  /**
   * Step 10: Streams the Epic Director agent (`POST /api/director-videos`) to
   * write a continuous shot and a multi-shot cut and render each on the selected video model.
   */
  async function runDirector(): Promise<void> {
    const directorFrames = store.get(directorFramesAtom)
    const characterSheets =
      store.get(burstRunAtom)?.inputs?.characterSheets ?? NO_CHARACTER_SHEETS
    if (
      isRunInFlight(store.get(directorRunAtom)) ||
      directorFrames.length === 0 ||
      characterSheets.length === 0
    ) {
      return
    }

    const threadId = store.get(activeThreadIdAtom)
    const controller = directorRunControl.start(threadId)

    const startedAt = Date.now()
    const isFirstRun = store.get(directorChatAtom).length === 0
    const brief = store.get(directorBriefAtom).trim() || undefined
    const lookLine = store.get(cameraLookLineAtom).trim()
    const promptsOnly = store.get(directorPromptsOnlyAtom)
    const shotList = store.get(shotListAtom)
    const isStoryboardDisabled = store.get(isStoryboardDisabledAtom)
    const directorDuration = store.get(directorDurationAtom)
    const directorTechnique = store.get(effectiveDirectorTechniqueAtom)
    const videoModel = store.get(effectiveVideoModelAtom)
    const videoModelOption = resolveVideoModelOption(videoModel)
    const inputs: DirectorRunInputs = {
      brief,
      cameraReport: lookLine ? { lookLine } : undefined,
      characterSheets: [...characterSheets],
      directorTechnique,
      durationSeconds: directorDuration,
      frames: [...directorFrames],
      videoModel,
    }

    store.set(directorRunAtom, {
      inputs,
      message: "Epic Director is reading character sheets & selected stills…",
      promptsOnly,
      startedAt,
      status: "directing",
      videos: [],
    })
    startFreshChatTakes(startedAt)

    store.set(requestCanvasFocusAtom, { reason: "auto", stepId: "director" })

    await withThreadJob(threadId, async () => {
      try {
        await streamDirectorVideos(
        {
          ...inputs,
          characterSheets: withCastVoices(
            inputs.characterSheets,
            store.get(characterVoicesAtom),
            store.get(characterVideoSheetsAtom),
            store.get(characterPerformanceNotesAtom),
            store.get(characterVoiceAccentsAtom)
          ),
          promptsOnly,
          shotList: isStoryboardDisabled
            ? undefined
            : toDirectorShotList(
                shotList,
                directorFrames.map((frame) => frame.imageUrl),
                characterSheets.length
              ),
          threadId,
        },
        (event) => {
          if (controller.signal.aborted) return

          if (event.type === "status") {
            writeThreadField(threadId, "directorRun", (prev) =>
              prev ? { ...prev, message: event.message } : prev
            )
            return
          }

          if (event.type === "director.plan") {
            const clipStart = Date.now()
            const renderKind = videoModelOption.supportsDraftUpscale
              ? "drafts"
              : "videos"
            writeThreadField(threadId, "directorRun", (prev) => ({
              inputs: prev?.inputs ?? inputs,
              message: promptsOnly
                ? "Saving prompt files…"
                : `Rendering 2 × ${inputs.durationSeconds}s ${videoModelOption.longLabel} ${renderKind} (${videoModelOption.directorResolution}) in parallel…`,
              promptsOnly,
              startedAt: prev?.startedAt ?? startedAt,
              status: "generating",
              videos: event.videos.map((spec) => ({
                ...spec,
                durationSeconds: inputs.durationSeconds,
                resolution: videoModelOption.directorResolution,
                startedAt: clipStart,
                status: "generating",
                videoModel,
              })),
            }))
            return
          }

          if (event.type === "director.video") {
            writeThreadField(threadId, "directorRun", (prev) => {
              if (!prev) return prev
              return {
                ...prev,
                videos: updateItemBy(
                  prev.videos,
                  (item) => item.variationNumber,
                  event.video.variationNumber,
                  () => event.video
                ),
              }
            })
            return
          }

          if (event.type === "done") {
            writeThreadField(threadId, "directorRun", (prev) =>
              prev
                ? {
                    ...prev,
                    message: undefined,
                    status: "done",
                    videos: failPendingItems(
                      prev.videos,
                      UNFINISHED_ITEM_MESSAGE
                    ),
                  }
                : prev
            )
            if (isFirstRun && !promptsOnly && isActiveThread(threadId)) {
              store.set(directorChatOpenAtom, true)
            }
          }
        },
        controller.signal
      )
      if (controller.signal.aborted) return

      // A stream that closes without `done` or `error` must not leave the run spinning.
      writeThreadField(threadId, "directorRun", (prev) => {
        if (!prev || !isRunInFlight(prev)) return prev
        const { error, items, status } = settleRun(
          prev.videos,
          UNFINISHED_RUN_MESSAGE
        )
        return { ...prev, error, message: undefined, status, videos: items }
      })
    } catch (error) {
      if (controller.signal.aborted) return
      const message = getErrorMessage(error, "Epic Director failed.")

      writeThreadField(threadId, "directorRun", (prev) => ({
        error: message,
        inputs: prev?.inputs ?? inputs,
        promptsOnly,
        status: "error",
        videos: failPendingItems(prev?.videos ?? [], message),
      }))
      }
    })
  }

  /** Finds a draft of the original run (`takeId` is `null`) or of a chat take. */
  function findDraft(
    takeId: string | null,
    variationNumber: DirectorVariationNumber
  ): DirectorVideoResultItem | undefined {
    const drafts =
      takeId === null
        ? store.get(directorRunAtom)?.videos
        : store
            .get(directorTakesAtom)
            .find((take) => take.id === takeId)?.videos
    return drafts?.find((item) => item.variationNumber === variationNumber)
  }

  /**
   * Applies `updater` to one draft in the owning thread's Director run, or
   * in a chat take.
   */
  function patchDraft(
    threadId: string,
    takeId: string | null,
    variationNumber: DirectorVariationNumber,
    updater: (item: DirectorVideoResultItem) => DirectorVideoResultItem
  ): void {
    if (takeId === null) {
      writeThreadField(threadId, "directorRun", (prev) =>
        prev
          ? {
              ...prev,
              videos: updateItemBy(
                prev.videos,
                (item) => item.variationNumber,
                variationNumber,
                updater
              ),
            }
          : prev
      )
      return
    }
    writeThreadField(threadId, "directorTakes", (prev) =>
      prev.map((take) =>
        take.id === takeId
          ? {
              ...take,
              videos: take.videos.map((video) =>
                video.variationNumber === variationNumber
                  ? updater(video)
                  : video
              ),
            }
          : take
      )
    )
  }

  /**
   * Regenerates a single draft in place from its stored variation prompt.
   * `takeId` is `null` for the original run and the take's id for a chat take.
   */
  async function retryDirectorVideo(
    takeId: string | null,
    variationNumber: DirectorVariationNumber
  ): Promise<void> {
    const directorRun = store.get(directorRunAtom)
    const inputs = directorRun?.inputs
    const target = findDraft(takeId, variationNumber)
    if (!inputs || !target || target.status === "generating") return

    const threadId = store.get(activeThreadIdAtom)
    const videoModel = store.get(effectiveVideoModelAtom)
    const videoModelOption = resolveVideoModelOption(videoModel)
    const startedAt = Date.now()
    patchDraft(threadId, takeId, variationNumber, (item) => ({
      ...markGenerating(clearDraftUpscale(item), startedAt),
      resolution: videoModelOption.directorResolution,
      videoModel,
    }))

    await withThreadJob(threadId, async () => {
      try {
        const refreshed = await regenerateDirectorVideo({
        characterSheets: withCastVoices(
          inputs.characterSheets,
          store.get(characterVoicesAtom),
          store.get(characterVideoSheetsAtom),
          store.get(characterPerformanceNotesAtom),
          store.get(characterVoiceAccentsAtom)
        ),
        durationSeconds: inputs.durationSeconds,
        frames: inputs.frames,
        promptsOnly: takeId === null && directorRun?.promptsOnly,
        threadId,
        video: {
          prompt: target.prompt,
          stageArchitecture: target.stageArchitecture,
          styleLabel: target.styleLabel,
          variationNumber: target.variationNumber,
        },
        videoModel,
      })

      patchDraft(threadId, takeId, variationNumber, (item) =>
        resolveAttempt(item, startedAt, () => refreshed)
      )
    } catch (error) {
      const message = getErrorMessage(error, "Director regeneration failed.")

      patchDraft(threadId, takeId, variationNumber, (item) =>
        resolveAttempt(item, startedAt, () => markError(item, message))
      )
      }
    })
  }

  /**
   * Completes a finished draft at 1080p from its fal `draft_id`.
   * `takeId` is `null` for the original run and the take's id for a chat take.
   */
  async function upscaleDirectorVideo(
    takeId: string | null,
    variationNumber: DirectorVariationNumber
  ): Promise<void> {
    const target = findDraft(takeId, variationNumber)
    if (!canUpscaleDraftAsset(target)) return

    const threadId = store.get(activeThreadIdAtom)
    const { draftId, draftModelId } = target
    const startedAt = Date.now()

    patchDraft(threadId, takeId, variationNumber, (item) =>
      markUpscaleGenerating(item, startedAt)
    )

    const isStillSameDraft = (item: DirectorVideoResultItem) =>
      item.draftId === draftId && item.upscaleStartedAt === startedAt

    await withThreadJob(threadId, async () => {
      try {
        const { videoUrl } = await fetchDirectorVideoUpscale({
        draftId,
        draftModelId: draftModelId as DirectorDraftModelId,
        threadId,
        variationNumber,
      })

      patchDraft(threadId, takeId, variationNumber, (item) =>
        isStillSameDraft(item) ? markUpscaleReady(item, videoUrl) : item
      )
    } catch (error) {
      const message = getErrorMessage(error, "Director 1080p upscale failed.")

      patchDraft(threadId, takeId, variationNumber, (item) =>
        isStillSameDraft(item) ? markUpscaleError(item, message) : item
      )
      }
    })
  }

  function toggleDirectorFrame(imageUrl: string): void {
    store.set(toggleDirectorFrameAtom, imageUrl)
  }

  return {
    resetDirectorMutation: directorRunControl.reset,
    retryDirectorVideo,
    runDirector,
    toggleDirectorFrame,
    upscaleDirectorVideo,
  }
}
