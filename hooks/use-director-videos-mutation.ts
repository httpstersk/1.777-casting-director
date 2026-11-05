"use client"

import { useAtom, useAtomValue, useSetAtom } from "jotai"

import {
  fetchDirectorVideoUpscale,
  regenerateDirectorVideo,
  streamDirectorVideos,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  directorBriefAtom,
  directorDurationAtom,
  directorFramesAtom,
  directorRunAtom,
  requestCanvasFocusAtom,
  toggleDirectorFrameAtom,
} from "@/lib/atoms"
import type { DirectorDraftModelId } from "@/lib/pipeline/constants"
import type {
  BurstCharacterSheetRef,
  DirectorRunInputs,
  DirectorVariationNumber,
  DirectorVideoResultItem,
} from "@/lib/pipeline/types"
import {
  failPendingItems,
  markError,
  markGenerating,
  updateItemBy,
  useAbortableRun,
  writeIfActiveThread,
} from "@/lib/runs"
import { getErrorMessage } from "@/lib/utils"

const NO_CHARACTER_SHEETS: readonly BurstCharacterSheetRef[] = []

/**
 * Custom hook managing Step 08 (Epic Director): the selected Step 07 stills,
 * the brief and duration, the streaming Epic Director run
 * (`POST /api/director-videos`), per-draft regeneration, and one-click 1080p
 * completion of a finished draft (`POST /api/director-videos/upscale`).
 *
 * Character sheets come from the burst run that produced the stills, so the
 * cast always matches the selected frames.
 */
export function useDirectorVideosMutation() {
  const activeThreadId = useAtomValue(activeThreadIdAtom)
  const burstRun = useAtomValue(burstRunAtom)
  const directorFrames = useAtomValue(directorFramesAtom)
  const [directorRun, setDirectorRun] = useAtom(directorRunAtom)
  const [directorBrief, setDirectorBrief] = useAtom(directorBriefAtom)
  const [directorDuration, setDirectorDuration] = useAtom(directorDurationAtom)
  const toggleDirectorFrame = useSetAtom(toggleDirectorFrameAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const directorRunControl = useAbortableRun()

  const characterSheets =
    burstRun?.inputs?.characterSheets ?? NO_CHARACTER_SHEETS

  const isDirectorLoading =
    directorRun?.status === "waiting" ||
    directorRun?.status === "directing" ||
    directorRun?.status === "generating"

  const canRunDirector =
    !isDirectorLoading &&
    directorFrames.length > 0 &&
    characterSheets.length > 0

  /**
   * Step 08: Streams the Epic Director agent (`POST /api/director-videos`) to
   * write a continuous shot and a multi-shot cut and render each as a Seedance 2.5 480p draft from
   * the character sheets, selected stills, and brief.
   */
  async function runDirector(): Promise<void> {
    if (!canRunDirector) return

    const threadId = activeThreadId
    const controller = directorRunControl.start()

    const startedAt = Date.now()
    const brief = directorBrief.trim() || undefined
    const inputs: DirectorRunInputs = {
      brief,
      characterSheets: [...characterSheets],
      durationSeconds: directorDuration,
      frames: [...directorFrames],
    }

    setDirectorRun({
      inputs,
      message: "Epic Director is reading character sheets & selected stills…",
      startedAt,
      status: "directing",
      videos: [],
    })

    requestCanvasFocus({ reason: "auto", stepId: "director" })

    try {
      await streamDirectorVideos(
        { ...inputs, threadId },
        (event) => {
          if (controller.signal.aborted) return

          if (event.type === "status") {
            writeIfActiveThread(threadId, () => {
              setDirectorRun((prev) =>
                prev ? { ...prev, message: event.message } : prev
              )
            })
            return
          }

          if (event.type === "director.plan") {
            const clipStart = Date.now()
            writeIfActiveThread(threadId, () => {
              setDirectorRun((prev) => ({
                inputs: prev?.inputs ?? inputs,
                message: `Rendering 2 × ${inputs.durationSeconds}s Seedance 2.5 drafts (480p) in parallel…`,
                startedAt: prev?.startedAt ?? startedAt,
                status: "generating",
                videos: event.videos.map((spec) => ({
                  ...spec,
                  durationSeconds: inputs.durationSeconds,
                  startedAt: clipStart,
                  status: "generating",
                })),
              }))
            })
            return
          }

          if (event.type === "director.video") {
            writeIfActiveThread(threadId, () => {
              setDirectorRun((prev) => {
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
            })
            return
          }

          if (event.type === "done") {
            writeIfActiveThread(threadId, () => {
              setDirectorRun((prev) =>
                prev ? { ...prev, message: undefined, status: "done" } : prev
              )
            })
          }
        },
        controller.signal
      )
    } catch (error) {
      if (controller.signal.aborted) return
      const message = getErrorMessage(error, "Epic Director failed.")

      writeIfActiveThread(threadId, () => {
        setDirectorRun((prev) => ({
          error: message,
          inputs: prev?.inputs ?? inputs,
          status: "error",
          videos: failPendingItems(prev?.videos ?? [], message),
        }))
      })
    }
  }

  /** Regenerates a single draft in place from its stored variation prompt. */
  async function retryDirectorVideo(
    variationNumber: DirectorVariationNumber
  ): Promise<void> {
    const inputs = directorRun?.inputs
    const target = directorRun?.videos.find(
      (item) => item.variationNumber === variationNumber
    )
    if (!inputs || !target || target.status === "generating") return

    const threadId = activeThreadId
    const startedAt = Date.now()
    setDirectorRun((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        videos: updateItemBy(
          prev.videos,
          (item) => item.variationNumber,
          variationNumber,
          (item) => markGenerating(item, startedAt)
        ),
      }
    })

    try {
      const refreshed = await regenerateDirectorVideo({
        characterSheets: inputs.characterSheets,
        durationSeconds: inputs.durationSeconds,
        frames: inputs.frames,
        threadId,
        video: {
          prompt: target.prompt,
          stageArchitecture: target.stageArchitecture,
          styleLabel: target.styleLabel,
          variationNumber: target.variationNumber,
        },
      })

      writeIfActiveThread(threadId, () => {
        setDirectorRun((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            videos: updateItemBy(
              prev.videos,
              (item) => item.variationNumber,
              variationNumber,
              () => refreshed
            ),
          }
        })
      })
    } catch (error) {
      const message = getErrorMessage(error, "Director regeneration failed.")

      writeIfActiveThread(threadId, () => {
        setDirectorRun((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            videos: updateItemBy(
              prev.videos,
              (item) => item.variationNumber,
              variationNumber,
              (item) => markError(item, message)
            ),
          }
        })
      })
    }
  }

  /** Applies `updater` to one draft in the shared Director run. */
  function patchDirectorVideo(
    variationNumber: DirectorVariationNumber,
    updater: (item: DirectorVideoResultItem) => DirectorVideoResultItem
  ): void {
    setDirectorRun((prev) =>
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
  }

  /**
   * Completes a finished draft at 1080p from its fal `draft_id` and stores the
   * result beside the 480p draft, which keeps playing until the 1080p clip lands.
   */
  async function upscaleDirectorVideo(
    variationNumber: DirectorVariationNumber
  ): Promise<void> {
    const target = directorRun?.videos.find(
      (item) => item.variationNumber === variationNumber
    )
    if (
      !target ||
      target.status !== "ready" ||
      !target.draftId ||
      !target.draftModelId ||
      target.upscaleStatus === "generating" ||
      target.upscaleStatus === "ready"
    ) {
      return
    }

    const threadId = activeThreadId
    const { draftId, draftModelId } = target
    const startedAt = Date.now()

    patchDirectorVideo(variationNumber, (item) => ({
      ...item,
      upscaleError: undefined,
      upscaleStartedAt: startedAt,
      upscaleStatus: "generating",
    }))

    // A regenerated draft gets a new `draftId`; ignore a result for the old one.
    const isStillSameDraft = (item: DirectorVideoResultItem) =>
      item.draftId === draftId

    try {
      const { videoUrl } = await fetchDirectorVideoUpscale({
        draftId,
        draftModelId: draftModelId as DirectorDraftModelId,
        threadId,
        variationNumber,
      })

      writeIfActiveThread(threadId, () => {
        patchDirectorVideo(variationNumber, (item) =>
          isStillSameDraft(item)
            ? {
                ...item,
                upscaledVideoUrl: videoUrl,
                upscaleError: undefined,
                upscaleStatus: "ready",
              }
            : item
        )
      })
    } catch (error) {
      const message = getErrorMessage(error, "Director 1080p upscale failed.")

      writeIfActiveThread(threadId, () => {
        patchDirectorVideo(variationNumber, (item) =>
          isStillSameDraft(item)
            ? { ...item, upscaleError: message, upscaleStatus: "error" }
            : item
        )
      })
    }
  }

  return {
    canRunDirector,
    directorBrief,
    directorCharacterSheetCount: characterSheets.length,
    directorDuration,
    directorError:
      directorRun?.status === "error" ? (directorRun.error ?? null) : null,
    directorFrames,
    directorRun,
    directorStatusMessage: directorRun?.message ?? null,
    isDirectorLoading,
    resetDirectorMutation: directorRunControl.reset,
    retryDirectorVideo,
    runDirector,
    setDirectorBrief,
    setDirectorDuration,
    toggleDirectorFrame,
    upscaleDirectorVideo,
  }
}
