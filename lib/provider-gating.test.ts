import { describe, expect, test } from "bun:test"
import { createStore } from "jotai"

import {
  effectiveImageModelAtom,
  effectiveVideoModelAtom,
  effectivePrevizHighFidelityAtom,
  imageModelAtom,
  mediaProviderAtom,
  previzHighFidelityAtom,
  providerCapabilitiesAtom,
  videoModelAtom,
} from "@/lib/atoms"
import type { MediaProviderId } from "@/lib/pipeline/providers/provider-ids"

function storeFor(provider: MediaProviderId) {
  const store = createStore()
  store.set(mediaProviderAtom, provider)
  return store
}

describe("provider gating atoms", () => {
  test("Replicate has no meshes or voices, and previz falls back to basic shapes", () => {
    const store = storeFor("replicate")
    store.set(previzHighFidelityAtom, true)
    expect(store.get(providerCapabilitiesAtom)).toEqual({
      draftUpscale: false,
      previzMesh: false,
      voiceCleanup: false,
      voiceDesign: false,
    })
    expect(store.get(effectivePrevizHighFidelityAtom)).toBe(false)
  })

  test("fal keeps high fidelity and every capability", () => {
    const store = storeFor("fal")
    store.set(previzHighFidelityAtom, true)
    expect(Object.values(store.get(providerCapabilitiesAtom)).every(Boolean)).toBe(true)
    expect(store.get(effectivePrevizHighFidelityAtom)).toBe(true)
  })

  test("Sunra keeps models, voice design, and draft upscale, but disables meshes and voice cleanup", () => {
    const store = storeFor("sunra")
    store.set(previzHighFidelityAtom, true)
    expect(store.get(providerCapabilitiesAtom)).toEqual({
      draftUpscale: true,
      previzMesh: false,
      voiceCleanup: false,
      voiceDesign: true,
    })
    expect(store.get(effectivePrevizHighFidelityAtom)).toBe(false)
    store.set(imageModelAtom, "seedream")
    store.set(videoModelAtom, "muse-video-2")
    expect(store.get(effectiveImageModelAtom)).toBe("seedream")
    expect(store.get(effectiveVideoModelAtom)).toBe("muse-video-2")
  })

  test("Krea AI keeps all models, voice design, draft upscale, and 3D previz meshes, disabling voice cleanup only", () => {
    const store = storeFor("krea")
    store.set(previzHighFidelityAtom, true)
    expect(store.get(providerCapabilitiesAtom)).toEqual({
      draftUpscale: true,
      previzMesh: true,
      voiceCleanup: false,
      voiceDesign: true,
    })
    expect(store.get(effectivePrevizHighFidelityAtom)).toBe(true)
    store.set(imageModelAtom, "seedream")
    store.set(videoModelAtom, "muse-video-2")
    expect(store.get(effectiveImageModelAtom)).toBe("seedream")
    expect(store.get(effectiveVideoModelAtom)).toBe("muse-video-2")
  })

  test("an unavailable stored model is replaced only while the provider lacks it", () => {
    const store = storeFor("replicate")
    store.set(imageModelAtom, "seedream")
    store.set(videoModelAtom, "muse-video-2")
    expect(store.get(effectiveImageModelAtom)).not.toBe("seedream")
    expect(store.get(effectiveVideoModelAtom)).not.toBe("muse-video-2")
    store.set(mediaProviderAtom, "pika")
    expect(store.get(effectiveImageModelAtom)).toBe("seedream")
    expect(store.get(effectiveVideoModelAtom)).toBe("muse-video-2")
    expect(store.get(imageModelAtom)).toBe("seedream")
  })
})
