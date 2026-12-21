"use client"

import type { ReactNode } from "react"

import { useMountEffect } from "@/hooks/use-mount-effect"
import { useWindowKeydown } from "@/hooks/use-window-keydown"
import { isGlobalShortcutEvent } from "@/lib/utils"

const THEME_STORAGE_KEY = "theme"
type Theme = "dark" | "light"

function applyTheme(theme: Theme): void {
  const root = document.documentElement
  root.classList.remove("light", "dark")
  root.classList.add(theme)
  root.style.colorScheme = theme
}

function readCurrentTheme(): Theme {
  return document.documentElement.classList.contains("light") ? "light" : "dark"
}

/**
 * Class-based dark/light theme manager with a global "D" toggle hotkey and
 * cross-tab `localStorage` sync. The pre-paint script lives in the server
 * `RootLayout` `<head>` so React 19 never encounters a `<script>` tag inside a
 * client component.
 */
function ThemeProvider({ children }: { children: ReactNode }) {
  useMountEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (
        event.storageArea !== window.localStorage ||
        event.key !== THEME_STORAGE_KEY
      ) {
        return
      }
      const next: Theme = event.newValue === "light" ? "light" : "dark"
      applyTheme(next)
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  })

  useWindowKeydown((event) => {
    if (!isGlobalShortcutEvent(event)) return
    if (event.key.toLowerCase() !== "d") return

    const next: Theme = readCurrentTheme() === "dark" ? "light" : "dark"
    applyTheme(next)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Ignore unavailable storage.
    }
  })

  return children
}

export { ThemeProvider }
