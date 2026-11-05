"use client"

import type { CSSProperties, ReactNode } from "react"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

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

const SIDEBAR_STYLE: CSSProperties = {
  "--sidebar-width": STUDIO_SIDEBAR_WIDTH,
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
      {sidebar}
      <SidebarInset
        className="relative flex h-dvh w-full flex-col overflow-hidden"
        id={STUDIO_MAIN_CONTENT_ID}
        role="main"
        tabIndex={-1}
      >
        <h1 className="sr-only">Casting Director studio</h1>
        {children}
      </SidebarInset>
      {rightSidebar}
    </SidebarProvider>
  )
}
