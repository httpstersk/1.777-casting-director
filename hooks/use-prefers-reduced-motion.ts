import * as React from "react"

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"

/** Subscribes `callback` to `prefers-reduced-motion` changes; returns the unsubscribe function. */
function subscribeToReducedMotion(callback: () => void): () => void {
  const mql = window.matchMedia(REDUCED_MOTION_QUERY)
  mql.addEventListener("change", callback)
  return () => mql.removeEventListener("change", callback)
}

/** Reads the user's current `prefers-reduced-motion` preference. */
function getReducedMotionSnapshot(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

/** Server-rendered snapshot: always `false` (motion allowed) before hydration. */
function getServerSnapshot(): boolean {
  return false
}

/**
 * Subscribes to the user's `prefers-reduced-motion: reduce` setting using `useSyncExternalStore`.
 */
export function usePrefersReducedMotion(): boolean {
  return React.useSyncExternalStore(
    subscribeToReducedMotion,
    getReducedMotionSnapshot,
    getServerSnapshot
  )
}
