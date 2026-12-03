"use client"

import { useEffect } from "react"

/**
 * Runs a one-time external synchronization effect on mount with optional
 * cleanup on unmount. Makes mount-only intent explicit instead of scattering
 * raw `useEffect(..., [])` calls across components.
 */
export function useMountEffect(effect: () => void | (() => void)): void {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(effect, [])
}
