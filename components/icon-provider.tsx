"use client"

import { IconContext } from "@phosphor-icons/react"
import type { ReactNode } from "react"

const ICON_CONTEXT_VALUE = { weight: "light" } as const

/**
 * Sets the studio-wide Phosphor default to the hairline "light" weight.
 * Solid glyphs (play, pause) still opt into `weight="fill"` per use.
 */
export function IconProvider({ children }: { children: ReactNode }) {
  return (
    <IconContext.Provider value={ICON_CONTEXT_VALUE}>
      {children}
    </IconContext.Provider>
  )
}
