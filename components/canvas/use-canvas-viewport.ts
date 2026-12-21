"use client"

import { useReactFlowStoreApi } from "@xyflow/react"
import { useStore } from "jotai"

import { useSidebar } from "@/components/ui/sidebar"
import { directorChatOpenAtom } from "@/lib/atoms"
import { type CanvasFitMode, getCanvasFitPadding } from "@/lib/canvas/layout"

const DESKTOP_BREAKPOINT_PX = 768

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
 * Reads live viewport dimensions and right-sidebar state on demand so consumers
 * do not re-render on window resize or chat toggles.
 */
export function useCanvasFitPadding() {
  const { open: isLeftSidebarOpen } = useSidebar()
  const jotaiStore = useStore()
  const { viewportStore } = useReactFlowStoreApi()

  return (mode: CanvasFitMode) => {
    const { height, width } = viewportStore.getState()
    const isDesktop = width >= DESKTOP_BREAKPOINT_PX
    const isRightSidebarOpen = jotaiStore.get(directorChatOpenAtom)
    return getCanvasFitPadding({
      leftSidebarOpen: isDesktop && isLeftSidebarOpen,
      mode,
      rightSidebarOpen: isDesktop && isRightSidebarOpen,
      viewportHeight: height,
      viewportWidth: width,
    })
  }
}
