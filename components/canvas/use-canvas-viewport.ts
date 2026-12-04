"use client"

import { useReactFlowStoreApi } from "@xyflow/react"
import { useAtomValue } from "jotai"

import { useSidebar } from "@/components/ui/sidebar"
import { directorChatOpenAtom } from "@/lib/atoms"
import { type CanvasFitMode, getCanvasFitPadding } from "@/lib/canvas/layout"

/**
 * Returns `0` when the user prefers reduced motion, otherwise `durationMs`.
 * Keeps React Flow viewport animations (`fitBounds`, `fitView`, `zoomIn`, `zoomOut`)
 * aligned with the CSS `prefers-reduced-motion: reduce` rules.
 */
export function getCanvasMotionDuration(durationMs: number): number {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return 0
  }
  return durationMs
}

/**
 * Returns an on-demand reader for chrome-aware React Flow v13 fit padding.
 * Reads live viewport dimensions via `viewportStore.getState()` when called so
 * consumers do not re-render on window resize.
 */
export function useCanvasFitPadding() {
  const { isMobile, open: isLeftSidebarOpen } = useSidebar()
  const isRightSidebarOpen = useAtomValue(directorChatOpenAtom)
  const { viewportStore } = useReactFlowStoreApi()

  return (mode: CanvasFitMode) => {
    const { height, width } = viewportStore.getState()
    return getCanvasFitPadding({
      leftSidebarOpen: !isMobile && isLeftSidebarOpen,
      mode,
      rightSidebarOpen: !isMobile && isRightSidebarOpen,
      viewportHeight: height,
      viewportWidth: width,
    })
  }
}
