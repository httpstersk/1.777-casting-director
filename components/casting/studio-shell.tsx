"use client"

import type { CSSProperties, ReactNode } from "react"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

/** Props for {@link StudioShellRoot}. */
export interface StudioShellRootProps {
  /** Full-bleed canvas and floating HUD children rendered inside `SidebarInset`. */
  children: ReactNode
  /** Collapsible shadcn thread history sidebar rendered beside the main inset. */
  sidebar?: ReactNode
}

const SIDEBAR_STYLE: CSSProperties = {
  "--sidebar-width": "17.5rem",
} as CSSProperties

/**
 * Root full-viewport studio shell wrapping the shadcn `SidebarProvider`
 * (collapsed by default so the React Flow canvas has full-screen breathing room)
 * and `SidebarInset` workspace.
 */
export function StudioShellRoot({ children, sidebar }: StudioShellRootProps) {
  return (
    <SidebarProvider
      className="bg-background text-foreground selection:bg-foreground selection:text-background"
      defaultOpen={false}
      style={SIDEBAR_STYLE}
    >
      {sidebar}
      <SidebarInset className="relative flex h-dvh w-full flex-col overflow-hidden">
        {children}
      </SidebarInset>
    </SidebarProvider>
  )
}
