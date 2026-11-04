import * as React from "react"

const MOBILE_BREAKPOINT = 768
const MOBILE_MEDIA_QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

/** Subscribes `callback` to mobile breakpoint crossings; returns the unsubscribe function. */
function subscribeToMobileQuery(callback: () => void): () => void {
  const mql = window.matchMedia(MOBILE_MEDIA_QUERY)
  mql.addEventListener("change", callback)
  return () => mql.removeEventListener("change", callback)
}

/** Reads whether the viewport is currently narrower than the mobile breakpoint. */
function getMobileSnapshot(): boolean {
  return window.innerWidth < MOBILE_BREAKPOINT
}

/** Server-rendered snapshot: always `false` (desktop layout) before hydration. */
function getServerSnapshot(): boolean {
  return false
}

/**
 * Subscribes to the mobile viewport breakpoint (`< 768px`) using `useSyncExternalStore`.
 */
export function useIsMobile(): boolean {
  return React.useSyncExternalStore(
    subscribeToMobileQuery,
    getMobileSnapshot,
    getServerSnapshot
  )
}
