"use client"

import { getDefaultStore, useSetAtom } from "jotai"
import { useCallback } from "react"

import { fetchSceneCameraReport } from "@/lib/api"
import {
  activeThreadIdAtom,
  cameraLookLineAtom,
  cameraZoomLensAtom,
  sceneCameraReportStatusAtom,
  sceneStillImageAtom,
} from "@/lib/atoms"
import type { SceneCameraReport } from "@/lib/pipeline/types"
import { useAbortableRun, writeIfActiveThread } from "@/lib/runs"

/** Options for {@link UseSceneCameraReport.analyzeSceneStill}. */
export interface AnalyzeSceneStillOptions {
  /** Empties the look line first. True for a new still, whose old look line no longer applies. */
  replaceExisting: boolean
  /** The scene still to read: a `/generated/...` URL or a base64 data URI. */
  sceneStill: string
  /** Thread the scene still belongs to. */
  threadId: string
}

/**
 * Custom hook that has the Scene Camera Analyst read the uploaded Step 04
 * scene still (`POST /api/scene-camera-report`) and writes the result into the
 * editable Camera field of Step 08.
 *
 * The analysis is advisory: a failure is reported through
 * `sceneCameraReportStatusAtom` so the node can offer a retry, and the user
 * can always write the look line by hand.
 */
export function useSceneCameraReport() {
  const analysisRun = useAbortableRun()
  const setLookLine = useSetAtom(cameraLookLineAtom)
  const setZoomLens = useSetAtom(cameraZoomLensAtom)
  const setStatus = useSetAtom(sceneCameraReportStatusAtom)

  async function analyzeSceneStill(
    options: AnalyzeSceneStillOptions
  ): Promise<void> {
    const { replaceExisting, sceneStill, threadId } = options
    const store = getDefaultStore()

    // A newer upload can finish persisting before an older one. Drop the stale call.
    if (store.get(sceneStillImageAtom) !== sceneStill) return

    const controller = analysisRun.start()
    setStatus("analyzing")
    if (replaceExisting) {
      setLookLine("")
      setZoomLens(false)
    }

    let report: SceneCameraReport | null = null
    try {
      report = await fetchSceneCameraReport(
        { sceneStillDataUri: sceneStill },
        controller.signal
      )
    } catch (error) {
      if (controller.signal.aborted) return
      console.warn("Scene camera analysis failed.", error)
    }

    if (controller.signal.aborted) return

    const result = report
    writeIfActiveThread(threadId, () => {
      if (result) {
        setLookLine(result.lookLine)
        setZoomLens(result.lensType === "zoom")
      }
      setStatus(result ? "idle" : "error")
    })
  }

  /** Reads the active thread's current scene still again, keeping the existing look line until the new one lands. */
  function reanalyzeSceneStill(): Promise<void> {
    const store = getDefaultStore()
    const sceneStill = store.get(sceneStillImageAtom)
    if (!sceneStill) return Promise.resolve()

    return analyzeSceneStill({
      replaceExisting: false,
      sceneStill,
      threadId: store.get(activeThreadIdAtom),
    })
  }

  /** Aborts any in-flight analysis without touching the stored look line (thread switch or reset). */
  const cancelCameraReport = useCallback(() => {
    analysisRun.reset()
    setStatus("idle")
  }, [analysisRun, setStatus])

  return { analyzeSceneStill, cancelCameraReport, reanalyzeSceneStill }
}
