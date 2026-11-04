"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"

import { useWindowKeydown } from "@/hooks/use-window-keydown"
import { isGlobalShortcutEvent } from "@/lib/utils"

/**
 * Wraps `next-themes` with class-based dark mode and a global "D" theme
 * toggle hotkey.
 */
function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      <ThemeHotkey />
      {children}
    </NextThemesProvider>
  )
}

/** Invisible helper that toggles light/dark theme on the "D" key (outside editable fields). */
function ThemeHotkey() {
  const { resolvedTheme, setTheme } = useTheme()

  useWindowKeydown((event) => {
    if (!isGlobalShortcutEvent(event)) return
    if (event.key.toLowerCase() !== "d") return

    setTheme(resolvedTheme === "dark" ? "light" : "dark")
  })

  return null
}

export { ThemeProvider }
