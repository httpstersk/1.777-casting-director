"use client"

import { getDefaultStore, useSetAtom } from "jotai"
import { useCallback } from "react"

import { fetchSceneCameraReport } from "@/lib/api"
import {
  activeThreadIdAtom,
  cameraLookLineAtom,
  sceneCameraReportStatusAtom,
  sceneImagesAtom,
  sceneStyleBlendAtom,
  sceneStyleRolesAtom,
} from "@/lib/atoms"
import { useAbortableRun, writeIfActiveThread } from "@/lib/runs"

/** Options for {@link UseSceneCameraReport.analyzeSceneImages}. */
export interface AnalyzeSceneImagesOptions {
  /** Empties the existing look line / style blend first. True when the scene image set changed. */
  replaceExisting: boolean
  /** Ordered scene images (`1` location still or `2`–`6` mood board refs). */
  sceneImages: readonly string[]
  /** Thread these scene images belong to. */
  threadId: string
}

function areSameSceneImages(
  a: readonly string[],
  b: readonly string[]
): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index])
}

/**
 * Custom hook coordinating Step 06 scene analysis (`POST /api/scene-camera-report`):
 * - 1 image: runs Scene Camera Analyst and fills Step 11's `cameraLookLine`.
 * - 2+ images: runs Scene Mood Board Analyst and fills both Step 06's editable
 *   `sceneStyleBlend` (+ per-image roles) and Step 11's `cameraLookLine`.
 *
 * Analysis is advisory: failures surface through `sceneCameraReportStatusAtom`
 * so both Step 06 and Step 11 can offer retry, and users can always edit by hand.
 */
export function useSceneCameraReport() {
  const analysisRun = useAbortableRun()
  const setLookLine = useSetAtom(cameraLookLineAtom)
  const setStyleBlend = useSetAtom(sceneStyleBlendAtom)
  const setStyleRoles = useSetAtom(sceneStyleRolesAtom)
  const setStatus = useSetAtom(sceneCameraReportStatusAtom)

  async function analyzeSceneImages(
    options: AnalyzeSceneImagesOptions
  ): Promise<void> {
    const { replaceExisting, sceneImages, threadId } = options
    const store = getDefaultStore()
    const snapshot = [...sceneImages]

    if (snapshot.length === 0) {
      analysisRun.reset()
      writeIfActiveThread(threadId, () => {
        setLookLine("")
        setStyleBlend("")
        setStyleRoles([])
        setStatus("idle")
      })
      return
    }

    // Drop stale calls if the user already modified the scene image set.
    if (!areSameSceneImages(store.get(sceneImagesAtom), snapshot)) return

    const isMoodBoard = snapshot.length > 1
    const controller = analysisRun.start()
    setStatus("analyzing")
    if (replaceExisting) {
      setLookLine("")
      setStyleBlend("")
      setStyleRoles([])
    } else if (!isMoodBoard) {
      setStyleBlend("")
      setStyleRoles([])
    }

    const result = await fetchSceneCameraReport(
      {
        sceneStillDataUri: snapshot[0]!,
        sceneStillDataUris: snapshot,
      },
      controller.signal
    ).catch((error) => {
      if (!controller.signal.aborted) {
        console.warn("Scene style & camera analysis failed.", error)
      }
      return null
    })

    if (controller.signal.aborted) return

    writeIfActiveThread(threadId, () => {
      if (result) {
        setLookLine(result.report.lookLine)
        if (result.mode === "mood-board") {
          setStyleBlend(result.report.styleBlend)
          setStyleRoles(result.report.imageContributions)
        } else {
          setStyleBlend("")
          setStyleRoles([])
        }
      }
      setStatus(result ? "idle" : "error")
    })
  }

  /** Reads the active thread's current scene still or mood board again, keeping existing text until new results land. */
  function reanalyzeSceneStill(): Promise<void> {
    const store = getDefaultStore()
    const sceneImages = store.get(sceneImagesAtom)
    if (sceneImages.length === 0) return Promise.resolve()

    return analyzeSceneImages({
      replaceExisting: false,
      sceneImages,
      threadId: store.get(activeThreadIdAtom),
    })
  }

  /** Aborts any in-flight analysis without touching stored text (thread switch, reset, or manual edit). */
  const cancelCameraReport = useCallback(() => {
    analysisRun.reset()
    setStatus("idle")
  }, [analysisRun, setStatus])

  return {
    analyzeSceneImages,
    cancelCameraReport,
    reanalyzeSceneStill,
  }
}
