import { describe, expect, test } from "bun:test"
import { createStore } from "jotai"

import {
  castingRunAtom,
  characterSheetsStateMapAtom,
  characterVideoSheetsAtom,
  characterVoiceAccentsAtom,
  characterVoicesAtom,
  selectedVariantNumbersAtom,
  selfieImagesAtom,
  shotListAtom,
} from "@/lib/atoms"

import {
  getDockStepViewAtom,
  getEdgeVisualStateAtom,
  getIsDockStepActiveAtom,
  getStepCanvasHintStateAtom,
  getStepGroupViewAtom,
  pipelineCountsAtom,
} from "./use-pipeline-counts"

describe("pipelineCountsAtom and narrow selectors", () => {
  test("derives counts and unlocks Props + Casting edge once a reference exists", () => {
    const store = createStore()
    const propsEdgeAtom = getEdgeVisualStateAtom("props", "reference")
    const propsGroupAtom = getStepGroupViewAtom("props")
    const referenceHintAtom = getStepCanvasHintStateAtom("reference")
    const castingHintAtom = getStepCanvasHintStateAtom("casting")

    expect(store.get(propsEdgeAtom)).toEqual({
      isAnimated: false,
      isUnlocked: false,
    })
    expect(store.get(propsGroupAtom).isUnlocked).toBe(false)

    store.set(selfieImagesAtom, ["/generated/t1/selfie.jpg"])

    expect(store.get(propsEdgeAtom)).toEqual({
      isAnimated: false,
      isUnlocked: true,
    })
    expect(store.get(propsGroupAtom).isUnlocked).toBe(true)
    expect(store.get(pipelineCountsAtom).selfieImage).toBe(
      "/generated/t1/selfie.jpg"
    )
    expect(store.get(referenceHintAtom).isRecommendedNext).toBe(true)
    expect(store.get(referenceHintAtom).liveHint).toBeTruthy()
    expect(store.get(castingHintAtom).isRecommendedNext).toBe(false)
    expect(store.get(castingHintAtom).liveHint).toBeNull()
  })

  test("preserves edge and group state references when unrelated shot text changes", () => {
    const store = createStore()
    const propsEdgeAtom = getEdgeVisualStateAtom("props", "reference")
    const castingGroupAtom = getStepGroupViewAtom("casting")

    store.set(shotListAtom, [
      {
        action: "Walks in",
        camera: "Wide",
        dialogue: "",
        durationSeconds: 5,
        id: "s1",
      },
    ])
    const edgeBefore = store.get(propsEdgeAtom)
    const groupBefore = store.get(castingGroupAtom)

    store.set(shotListAtom, [
      {
        action: "Walks in briskly",
        camera: "Medium",
        dialogue: "Hello",
        durationSeconds: 5,
        id: "s1",
      },
    ])

    expect(store.get(propsEdgeAtom)).toBe(edgeBefore)
    expect(store.get(castingGroupAtom)).toBe(groupBefore)
  })

  test("marks casting edge animated while casting run is in flight", () => {
    const store = createStore()
    const castingEdgeAtom = getEdgeVisualStateAtom("casting", "props")

    expect(store.get(castingEdgeAtom).isAnimated).toBe(false)

    store.set(castingRunAtom, {
      startedAt: 1,
      status: "generating",
      variants: [],
    })

    expect(store.get(castingEdgeAtom).isAnimated).toBe(true)
  })

  test("counts an accent-only video sheet update as missing", () => {
    const store = createStore()
    store.set(selectedVariantNumbersAtom, [1])
    store.set(characterSheetsStateMapAtom, {
      1: {
        label: "Character 01",
        sheetImageUrl: "/generated/t1/sheet-01.jpg",
        status: "ready",
        variantNumber: 1,
      },
    })
    store.set(characterVoicesAtom, {
      1: {
        audioUrl: "/generated/t1/voice-01.mp3",
        durationSeconds: 5,
        fileName: "voice-01.mp3",
      },
    })
    store.set(characterVideoSheetsAtom, {
      1: {
        durationSeconds: 10,
        label: "Character 01",
        sourceSheetImageUrl: "/generated/t1/sheet-01.jpg",
        sourceVoiceAudioUrl: "/generated/t1/voice-01.mp3",
        status: "done",
        useInDirector: false,
        variantNumber: 1,
        videoUrl: "/generated/t1/video-sheet-01.mp4",
      },
    })

    expect(store.get(pipelineCountsAtom).videoSheetMissingCount).toBe(0)

    store.set(characterVoiceAccentsAtom, { 1: "Scottish" })

    expect(store.get(pipelineCountsAtom).videoSheetMissingCount).toBe(1)
  })

  test("preserves dock pill view references across unrelated updates and tracks badge/busy/dimmed", () => {
    const store = createStore()
    const castingDockAtom = getDockStepViewAtom("casting")
    const castingActiveAtom = getIsDockStepActiveAtom("casting")

    const initial = store.get(castingDockAtom)
    expect(initial).toEqual({
      badge: undefined,
      isBusy: false,
      isDimmed: false,
    })
    expect(store.get(castingActiveAtom)).toBe(false)

    store.set(shotListAtom, [
      {
        action: "Turns toward the window",
        camera: "Close-up",
        dialogue: "",
        durationSeconds: 4,
        id: "shot-1",
      },
    ])

    expect(store.get(castingDockAtom)).toBe(initial)

    store.set(castingRunAtom, {
      startedAt: 1,
      status: "generating",
      variants: [],
    })

    expect(store.get(castingDockAtom).isBusy).toBe(true)
  })
})
