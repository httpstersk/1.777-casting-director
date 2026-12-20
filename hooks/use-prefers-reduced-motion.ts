import { useMediaQuery } from "./use-media-query"

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"

/** Subscribes to the user's `prefers-reduced-motion: reduce` setting. */
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery(REDUCED_MOTION_QUERY)
}
