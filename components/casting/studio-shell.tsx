"use client"

import type { CSSProperties, ReactNode } from "react"

import { useAtomValue, useSetAtom } from "jotai"

import {
  SidebarInset,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar"
import { useWindowKeydown } from "@/hooks/use-window-keydown"
import { directorChatOpenAtom, toggleDirectorChatAtom } from "@/lib/atoms"

/**
 * DOM id of the main workspace landmark. Shared with `app/layout.tsx`'s
 * "skip to main content" link so the two stay in sync.
 */
export const STUDIO_MAIN_CONTENT_ID = "studio-main-content"

/** Props for {@link StudioShellRoot}. */
export interface StudioShellRootProps {
  /** Full-bleed canvas and floating HUD children rendered inside `SidebarInset`. */
  children: ReactNode
  /** Right-hand panel rendered after the main inset; it sizes and collapses itself. */
  rightSidebar?: ReactNode
  /** Collapsible shadcn thread history sidebar rendered beside the main inset. */
  sidebar?: ReactNode
}

/** Width shared by the threads sidebar and the director chat panel. */
export const STUDIO_SIDEBAR_WIDTH = "22rem"

/** Slide motion shared by both overlay sidebars so they feel identical. */
export const STUDIO_SIDEBAR_MOTION =
  "transition-[transform,visibility] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"

/** Slide motion for chrome that makes room for an open sidebar, matching {@link STUDIO_SIDEBAR_MOTION}. */
export const STUDIO_CHROME_MOTION =
  "transition-[left,right,padding] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"

/** Edge of an open overlay sidebar panel: its width minus the 8px float margin. */
const SIDEBAR_PANEL_EDGE = `calc(${STUDIO_SIDEBAR_WIDTH} - 0.5rem)`

const SIDEBAR_STYLE: CSSProperties = {
  "--sidebar-width": STUDIO_SIDEBAR_WIDTH,
}

/**
 * ⌘. (Ctrl+.) collapses both sidebars when either is open, and reopens both
 * when neither is.
 */
function SidebarsShortcut() {
  const { isMobile, open, openMobile, setOpen, setOpenMobile } = useSidebar()
  const isChatOpen = useAtomValue(directorChatOpenAtom)
  const setChatOpen = useSetAtom(toggleDirectorChatAtom)

  useWindowKeydown((event) => {
    if (
      event.key !== "." ||
      !(event.metaKey || event.ctrlKey) ||
      event.altKey ||
      event.shiftKey
    ) {
      return
    }
    event.preventDefault()
    const next = !((isMobile ? openMobile : open) || isChatOpen)
    if (isMobile) setOpenMobile(next)
    else setOpen(next)
    setChatOpen(next)
  })

  return null
}

/**
 * The main landmark. Publishes `--chrome-left` and `--chrome-right`, the room
 * the open sidebars take, so the floating chrome slides clear of them.
 */
function StudioInset({ children }: { children: ReactNode }) {
  const { isMobile, open } = useSidebar()
  const isChatOpen = useAtomValue(directorChatOpenAtom)
  const style: CSSProperties = {
    "--chrome-left": !isMobile && open ? SIDEBAR_PANEL_EDGE : "0px",
    "--chrome-right": !isMobile && isChatOpen ? SIDEBAR_PANEL_EDGE : "0px",
  }

  return (
    <SidebarInset
      className="relative flex h-dvh w-full flex-col overflow-hidden"
      id={STUDIO_MAIN_CONTENT_ID}
      role="main"
      style={style}
      tabIndex={-1}
    >
      <h1 className="sr-only">Casting Director studio</h1>
      {children}
    </SidebarInset>
  )
}

/**
 * Root full-viewport studio shell wrapping the shadcn `SidebarProvider`
 * (collapsed by default so the React Flow canvas has full-screen breathing room)
 * and `SidebarInset` workspace. `SidebarInset` is exposed as the page's `main`
 * landmark (with a screen-reader-only heading) so the skip link in
 * `app/layout.tsx` has somewhere to land.
 */
export function StudioShellRoot({
  children,
  rightSidebar,
  sidebar,
}: StudioShellRootProps) {
  return (
    <SidebarProvider
      className="text-frame-foreground"
      defaultOpen={false}
      style={SIDEBAR_STYLE}
    >
      <SidebarsShortcut />
      {sidebar}
      <StudioInset>{children}</StudioInset>
      {rightSidebar}
    </SidebarProvider>
  )
}
