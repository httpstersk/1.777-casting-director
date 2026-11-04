"use client"

import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { useCallback, useRef } from "react"

import {
  persistUploadedMedia,
  regenerateBurstVideo,
  selectBurstFrames,
  streamBurstVideos,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  isThreadsHydratedAtom,
  requestCanvasFocusAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import { FRAME_SELECTS_CONCURRENCY } from "@/lib/pipeline/constants"
import type {
  BurstCharacterSheetRef,
  BurstFrameSet,
  BurstId,
  BurstRun,
  BurstVideoResultItem,
  CharacterSheetResult,
  FaceVariantResultItem,
  PropSheet,
} from "@/lib/pipeline/types"
import { createConcurrencyLimiter, readFileAsDataUri } from "@/lib/utils"

/** Options passed to {@link useBurstVideosMutation}. */
export interface UseBurstVideosMutationOptions {
  /** Awaits all background character sheets for the currently selected variants. */
  ensureAllSelectedSheetsReady: () => Promise<CharacterSheetResult[]>
  /** Prop sheets from Step 05; only those with `isIncluded` are sent. */
  propSheets: readonly PropSheet[]
  /** Currently selected character variants from Step 2. */
  selectedVariants: readonly FaceVariantResultItem[]
}

/**
 * Custom hook managing Step 4 (Scene Visual Still upload + optional brief) and
 * Step 5 (Streaming Burst Shooting Director run + per-clip regeneration).
 * Persists uploaded 16:9 scene stills to `public/generated/uploads/` on disk.
 */
export function useBurstVideosMutation({
  ensureAllSelectedSheetsReady,
  propSheets,
  selectedVariants,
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

  const abortControllerRef = useRef<AbortController | null>(null)
  const runSelectsRef = useRef(
    createConcurrencyLimiter(FRAME_SELECTS_CONCURRENCY)
  )

  /**
   * Runs the Frame Selects Editor (`POST /api/burst-frames`) on a ready burst
   * clip and writes up to 6 selects into `burstRun.selects`. Results are dropped
   * if the burst's `videoUrl` changed while the request was in flight.
   */
  const pickBurstFrames = useCallback(
    async (
      burst: BurstVideoResultItem,
      characterSheets: readonly BurstCharacterSheetRef[]
    ): Promise<void> => {
      const { burstId, videoUrl } = burst
      if (burst.status !== "ready" || !videoUrl) return

      setBurstRun((prev) => {
        if (!prev) return prev
        const current = prev.bursts.find((item) => item.burstId === burstId)
        if (current?.videoUrl !== videoUrl) return prev
        return withBurstSelects(prev, {
          burstId,
          frames: [],
          sourceVideoUrl: videoUrl,
          status: "generating",
        })
      })

      let result: BurstFrameSet
      try {
        result = await runSelectsRef.current(() =>
          selectBurstFrames({
            burst: {
              burstId,
              grammar: burst.grammar,
              prompt: burst.prompt,
              title: burst.title,
            },
            characterSheets,
            threadId: activeThreadId,
            videoUrl,
          })
        )
      } catch (error) {
        result = {
          burstId,
          error:
            error instanceof Error ? error.message : "Frame selection failed.",
          frames: [],
          sourceVideoUrl: videoUrl,
          status: "error",
        }
      }

      setBurstRun((prev) => {
        if (!prev) return prev
        const current = prev.bursts.find((item) => item.burstId === burstId)
        if (current?.videoUrl !== videoUrl) return prev
        return withBurstSelects(prev, result)
      })
    },
    [activeThreadId, setBurstRun]
  )

  /** Re-runs the Frame Selects Editor for a single ready burst clip. */
  const retryBurstFrames = useCallback(
    async (burstId: BurstId): Promise<void> => {
      const target = burstRun?.bursts.find((item) => item.burstId === burstId)
      if (!target) return
      if (burstRun?.selects?.[burstId]?.status === "generating") return
      await pickBurstFrames(target, burstRun?.inputs?.characterSheets ?? [])
    },
    [burstRun, pickBurstFrames]
  )

  const resetBurstMutation = useCallback(() => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
  }, [])

  /**
   * Step 4: Reads the uploaded 16:9 Scene Visual Still file and persists it
   * to `public/generated/<threadId>/01-uploads/` on the local filesystem.
   */
  const handleSceneStillUpload = useCallback(
    async (file: File): Promise<void> => {
      const dataUri = await readFileAsDataUri(file)
      setSceneStillFileName(file.name)
      setSceneStillImage(dataUri)
      // Before hydration the thread ID is a placeholder; keep the data URI in memory.
      if (!isThreadsHydrated) return

      try {
        const { url } = await persistUploadedMedia({
          category: "01-uploads",
          dataUri,
          prefix: "scene-still",
          threadId: activeThreadId,
        })
        setSceneStillImage(url)
      } catch {
        // Retain dataUri in memory if local upload persistence fails
      }
    },
    [
      activeThreadId,
      isThreadsHydrated,
      setSceneStillFileName,
      setSceneStillImage,
    ]
  )

  const isBurstLoading =
    burstRun?.status === "waiting" ||
    burstRun?.status === "directing" ||
    burstRun?.status === "generating"

  /**
   * Step 6: Synchronizes background character sheets and streams the Burst Shooting
   * Director agent (`POST /api/burst-videos`) to generate six 5-second Seedance 2.5 bursts,
   * passing along any Step 05 props that are switched on.
   */
  const runBurstShooting = useCallback(async (): Promise<void> => {
    if (!sceneStillImage || selectedVariants.length === 0 || isBurstLoading) {
      return
    }

    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    const startedAt = Date.now()
    setBurstRun({
      bursts: [],
      message:
        "Synchronizing background GPT Image 2.5 Sunburst character sheets…",
      startedAt,
      status: "waiting",
    })

    requestCanvasFocus({ reason: "auto", stepId: "bursts" })

    try {
      const resolvedSheets = await ensureAllSelectedSheetsReady()
      if (controller.signal.aborted) return

      if (resolvedSheets.length !== selectedVariants.length) {
        throw new Error(
          "One or more character sheets failed to generate. Retry the failed sheet in Group 03."
        )
      }

      const characterSheets = resolvedSheets.map((sheet) => ({
        label: sheet.label,
        sheetImageUrl: sheet.sheetImageUrl,
        variantNumber: sheet.variantNumber,
      }))

      const includedPropSheets = propSheets
        .filter((prop) => prop.isIncluded)
        .map((prop) => ({
          imageUrl: prop.imageUrl,
          label: prop.label.trim() || "Prop",
        }))

      const trimmedBrief = sceneBrief.trim() || undefined
      const inputs = {
        characterSheets,
        propSheets: includedPropSheets,
        sceneBrief: trimmedBrief,
        sceneStillImage,
      }

      setBurstRun({
        bursts: [],
        inputs,
        message:
          includedPropSheets.length > 0
            ? "Burst Shooting Director is reading scene still, character sheets & props…"
            : "Burst Shooting Director is reading scene still & character sheets…",
        startedAt,
        status: "directing",
      })

      await streamBurstVideos(
        {
          characterSheets,
          propSheets: includedPropSheets,
          sceneBrief: trimmedBrief,
          sceneStillDataUri: sceneStillImage,
          threadId: activeThreadId,
        },
        (event) => {
          if (controller.signal.aborted) return

          if (event.type === "status") {
            setBurstRun((prev) =>
              prev ? { ...prev, message: event.message } : prev
            )
            return
          }

          if (event.type === "burst.plan") {
            const clipStart = Date.now()
            setBurstRun((prev) => ({
              bursts: event.bursts.map((spec) => ({
                ...spec,
                durationSeconds: 5,
                startedAt: clipStart,
                status: "generating",
              })),
              inputs: prev?.inputs ?? inputs,
              message:
                "Rendering 6 × 5s Seedance 2.5 Draft bursts in parallel…",
              startedAt: prev?.startedAt ?? startedAt,
              status: "generating",
            }))
            return
          }

          if (event.type === "burst.video") {
            setBurstRun((prev) => {
              if (!prev) return prev
              return {
                ...prev,
                bursts: prev.bursts.map((item) =>
                  item.burstId === event.burst.burstId ? event.burst : item
                ),
              }
            })
            void pickBurstFrames(event.burst, characterSheets)
            return
          }

          if (event.type === "done") {
            setBurstRun((prev) =>
              prev
                ? {
                    ...prev,
                    message: undefined,
                    status: "done",
                  }
                : prev
            )
          }
        },
        controller.signal
      )
    } catch (error) {
      if (controller.signal.aborted) return
      const message =
        error instanceof Error
          ? error.message
          : "Burst Shooting Director failed."

      setBurstRun((prev) => ({
        bursts: (prev?.bursts ?? []).map((item) =>
          item.status === "generating"
            ? { ...item, error: message, status: "error" }
            : item
        ),
        error: message,
        inputs: prev?.inputs,
        status: "error",
      }))
    }
  }, [
    activeThreadId,
    ensureAllSelectedSheetsReady,
    isBurstLoading,
    pickBurstFrames,
    propSheets,
    requestCanvasFocus,
    sceneBrief,
    sceneStillImage,
    selectedVariants.length,
    setBurstRun,
  ])

  /**
   * Regenerates a single 5-second burst clip in place from its stored specification.
   */
  const retryBurstVideo = useCallback(
    async (burstId: BurstId): Promise<void> => {
      if (!burstRun) return
      const target = burstRun.bursts.find((item) => item.burstId === burstId)
      if (!target || target.status === "generating") return

      const resolvedSceneStill =
        burstRun.inputs?.sceneStillImage ?? sceneStillImage
      const resolvedSheets = burstRun.inputs?.characterSheets ?? []

      if (!resolvedSceneStill || resolvedSheets.length === 0) return

      const startedAt = Date.now()
      setBurstRun((prev) => {
        if (!prev) return prev
        return {
          ...withoutBurstSelects(prev, burstId),
          bursts: prev.bursts.map((item) =>
            item.burstId === burstId
              ? {
                  ...item,
                  error: undefined,
                  startedAt,
                  status: "generating",
                }
              : item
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
          propSheets: burstRun.inputs?.propSheets ?? [],
          sceneStillDataUri: resolvedSceneStill,
          threadId: activeThreadId,
        })

        setBurstRun((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            bursts: prev.bursts.map((item) =>
              item.burstId === burstId ? refreshed : item
            ),
          }
        })
        void pickBurstFrames(refreshed, resolvedSheets)
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Burst regeneration failed."

        setBurstRun((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            bursts: prev.bursts.map((item) =>
              item.burstId === burstId
                ? { ...item, error: message, status: "error" }
                : item
            ),
          }
        })
      }
    },
    [activeThreadId, burstRun, pickBurstFrames, sceneStillImage, setBurstRun]
  )

  return {
    burstError: burstRun?.status === "error" ? (burstRun.error ?? null) : null,
    burstRun,
    burstStatusMessage: burstRun?.message ?? null,
    handleSceneStillUpload,
    isBurstLoading,
    resetBurstMutation,
    retryBurstFrames,
    retryBurstVideo,
    runBurstShooting,
    sceneBrief,
    sceneStillFileName,
    sceneStillImage,
    setSceneBrief,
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
