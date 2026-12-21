"use client"

import { useRef } from "react"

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
 */
export function useAbortableRun(): AbortableRun {
  const controllerRef = useRef<AbortController | null>(null)

  function reset() {
    controllerRef.current?.abort()
    controllerRef.current = null
  }

  function start(): AbortController {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    return controller
  }

  return { reset, start }
}

/** Imperative handle returned by {@link useThreadedRuns}. */
export interface ThreadedRuns {
  /** Aborts the run in flight for `threadId`, if there is one. */
  reset: (threadId: string) => void
  /** Aborts `threadId`'s previous run and returns a fresh controller for the next one. */
  start: (threadId: string) => AbortController
}

/**
 * Like {@link useAbortableRun}, but scoped per thread: a run started on one
 * thread never aborts another thread's run, so media generation keeps going
 * when the user switches threads. One run of each kind is still the limit
 * *within* a thread. Deleting or resetting a thread aborts its run through
 * `reset(threadId)`.
 */
export function useThreadedRuns(): ThreadedRuns {
  const controllersRef = useRef<Map<string, AbortController> | null>(null)

  function getControllers(): Map<string, AbortController> {
    if (!controllersRef.current) {
      controllersRef.current = new Map()
    }
    return controllersRef.current
  }

  function reset(threadId: string) {
    const controllers = controllersRef.current
    const controller = controllers?.get(threadId)
    if (!controller) return
    controller.abort()
    controllers?.delete(threadId)
  }

  function start(threadId: string): AbortController {
    const controllers = getControllers()
    controllers.get(threadId)?.abort()
    const controller = new AbortController()
    controllers.set(threadId, controller)
    return controller
  }

  return { reset, start }
}
