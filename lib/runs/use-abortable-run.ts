"use client"

import { useCallback, useMemo, useRef } from "react"

/** Imperative handle returned by {@link useAbortableRun}. */
export interface AbortableRun {
  /** Aborts any in-flight run without starting a new one. */
  reset: () => void
  /** Aborts any in-flight run and returns a fresh controller for the next one. */
  start: () => AbortController
}

/**
 * Manages the single-in-flight `AbortController` lifecycle shared by every
 * streaming agent run (Step 2 Casting Director, Step 5 Burst Shooting Director):
 * starting a new run aborts the previous one, and `reset` aborts on thread
 * switch or unmount without starting a replacement.
 *
 * @returns `{ start, reset }` bound to a single ref-held controller.
 */
export function useAbortableRun(): AbortableRun {
  const controllerRef = useRef<AbortController | null>(null)

  const reset = useCallback(() => {
    controllerRef.current?.abort()
    controllerRef.current = null
  }, [])

  const start = useCallback((): AbortController => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    return controller
  }, [])

  // Memoized so callers can depend on the returned object in their own
  // `useCallback`/`useMemo` dependency arrays without invalidating on every render.
  return useMemo(() => ({ reset, start }), [reset, start])
}
