"use client"

import { useSetAtom } from "jotai"
import { useCallback, useEffect, useRef } from "react"

import { fetchWardrobeDescription } from "@/lib/api"
import { wardrobeAnalyzingKeysAtom } from "@/lib/atoms"
import { writeIfActiveThread } from "@/lib/runs"

/** Options for {@link UseWardrobeAnalysis.analyzeWardrobe}. */
export interface AnalyzeWardrobeOptions {
  /** Ordered wardrobe reference image data URIs or `/generated/...` URLs. */
  images: readonly string[]
  /** Analysis slot key (`MAIN_WARDROBE_ANALYSIS_KEY` or an extra character `id`). */
  key: string
  /** Invoked on the active thread once analysis finishes (`null` when analysis failed). */
  onComplete: (description: string | null) => void
  /** Thread that owns this wardrobe upload. */
  threadId: string
}

/**
 * Advisory vision analysis hook for Step 01 wardrobe uploads.
 *
 * Reads uploaded clothing image(s) via `POST /api/wardrobe-description` and
 * returns a concise outfit description to prefill the wardrobe input. Each
 * character slot (`"main"` or an extra character `id`) keeps its own
 * `AbortController` so concurrent characters do not cancel one another, and
 * every in-flight analysis aborts cleanly on manual edit, removal, or thread
 * switch.
 */
export function useWardrobeAnalysis() {
  const controllersRef = useRef<Map<string, AbortController>>(new Map())
  const setAnalyzingKeys = useSetAtom(wardrobeAnalyzingKeysAtom)

  const setKeyAnalyzing = useCallback(
    (key: string, analyzing: boolean) => {
      setAnalyzingKeys((prev) => {
        if (Boolean(prev[key]) === analyzing) return prev
        if (analyzing) return { ...prev, [key]: true }
        const next = { ...prev }
        delete next[key]
        return next
      })
    },
    [setAnalyzingKeys]
  )

  const cancelWardrobeAnalysis = useCallback(
    (key?: string) => {
      if (key !== undefined) {
        const controller = controllersRef.current.get(key)
        if (controller) {
          controller.abort()
          controllersRef.current.delete(key)
        }
        setKeyAnalyzing(key, false)
        return
      }

      for (const controller of controllersRef.current.values()) {
        controller.abort()
      }
      controllersRef.current.clear()
      setAnalyzingKeys({})
    },
    [setAnalyzingKeys, setKeyAnalyzing]
  )

  useEffect(() => {
    const controllers = controllersRef.current
    return () => {
      for (const controller of controllers.values()) {
        controller.abort()
      }
      controllers.clear()
    }
  }, [])

  const analyzeWardrobe = useCallback(
    async ({
      images,
      key,
      onComplete,
      threadId,
    }: AnalyzeWardrobeOptions): Promise<void> => {
      if (images.length === 0) return

      const previous = controllersRef.current.get(key)
      if (previous) previous.abort()

      const controller = new AbortController()
      controllersRef.current.set(key, controller)
      setKeyAnalyzing(key, true)

      const description = await fetchWardrobeDescription(
        { wardrobeImages: images },
        controller.signal
      ).catch((error) => {
        if (!controller.signal.aborted) {
          console.warn("Wardrobe analysis failed.", error)
        }
        return null
      })

      if (
        controller.signal.aborted ||
        controllersRef.current.get(key) !== controller
      ) {
        return
      }

      controllersRef.current.delete(key)
      writeIfActiveThread(threadId, () => {
        onComplete(description)
      })
      setKeyAnalyzing(key, false)
    },
    [setKeyAnalyzing]
  )

  return { analyzeWardrobe, cancelWardrobeAnalysis }
}

/** Return shape of {@link useWardrobeAnalysis}. */
export type UseWardrobeAnalysis = ReturnType<typeof useWardrobeAnalysis>
