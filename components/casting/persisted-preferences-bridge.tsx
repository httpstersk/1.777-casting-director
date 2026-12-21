"use client"

import { getDefaultStore } from "jotai"

import { useMountEffect } from "@/hooks/use-mount-effect"
import { persistedPreferenceAtoms } from "@/lib/atoms"

/**
 * Mounts every `localStorage` preference on the default store after hydration,
 * so they load their stored values even when no component on screen reads
 * them, such as when an API helper calls `store.get` on them.
 */
export function PersistedPreferencesBridge() {
  useMountEffect(() => {
    const store = getDefaultStore()
    const unsubscribes = persistedPreferenceAtoms.map((preferenceAtom) =>
      store.sub(preferenceAtom, () => {})
    )
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe()
    }
  })

  return null
}
