import { describe, expect, test } from "bun:test"

import type { CanvasStepId } from "@/lib/atoms"
import type { PipelineCounts } from "@/lib/canvas/pipeline-counts"

import {
  resolveActiveStepId,
  resolveEdgeUnlocked,
  resolveStepBadge,
  resolveStepBusy,
  resolveStepGroupStatus,
  resolveStepPill,
} from "./step-status"

const STEPS: CanvasStepId[] = [
  "reference",
  "casting",
  "sheets",
  "scene",
  "props",
  "previz",
  "world",
  "bursts",
  "selects",
  "shotList",
  "director",
]

const idle: PipelineCounts = {
  analysingSelectsCount: 0,
  burstRun: null,
  burstsIsBusy: false,
  castingIsBusy: false,
  castingRun: null,
  directorFramesCount: 0,
  directorIsBusy: false,
  directorRun: null,
  isDirectCast: false,
  isStoryboardDisabled: false,
  mainSelectedCount: 0,
  pendingSheetsCount: 0,
  previzHighFidelity: false,
  previzIsBusy: false,
  previzMeshes: { ready: 0, total: 0 },
  previzState: null,
  propCounts: { included: 0, total: 0 },
  readyBurstsCount: 0,
  readyDirectorVideosCount: 0,
  readySheetsCount: 0,
  readyVariantsCount: 0,
  sceneStillImage: null,
  selectSets: [],
  selectedCount: 0,
  selectedFramesCount: 0,
  selectsIsBusy: false,
  selfieImage: null,
  shotCount: 0,
  shotListIsBusy: false,
  sheetsIsBusy: false,
  worldIsBusy: false,
  worldIsStale: false,
  worldKeptViews: 0,
  worldState: null,
}

describe("step status", () => {
  test("a fresh thread unlocks only the reference step and shows nothing busy", () => {
    const unlocked = STEPS.filter((id) => resolveStepGroupStatus(id, idle).isUnlocked)
    expect(unlocked).toEqual(["reference"])
    for (const id of STEPS) {
      expect(resolveStepBusy(id, idle)).toBe(false)
      expect(resolveStepPill(id, idle)).toBeNull()
      expect(resolveStepBadge(id, idle)).toBeUndefined()
      expect(resolveEdgeUnlocked(id, idle)).toBe(false)
    }
    expect(resolveActiveStepId(idle, undefined)).toBe("reference")
  })

  test("a failed world shows Failed on the header", () => {
    const counts = {
      ...idle,
      sceneStillImage: "/s.png",
      worldState: { status: "error" } as never,
    }
    expect(resolveStepPill("world", counts)).toBe("Failed")
    expect(resolveActiveStepId(counts, undefined)).toBe("world")
  })

  test("storyboard off dims and skips the shot list, and its edge stays locked", () => {
    const counts = { ...idle, isStoryboardDisabled: true, shotListIsBusy: true }
    const status = resolveStepGroupStatus("shotList", counts)
    expect(status).toEqual({ isBusy: false, isDimmed: true, isUnlocked: true, statusPill: "Skipped" })
    expect(resolveEdgeUnlocked("shotList", counts)).toBe(false)
  })

  test("skip casting dims casting and pills Skipped", () => {
    const counts = { ...idle, isDirectCast: true, selfieImage: "/a.png" }
    expect(resolveStepGroupStatus("casting", counts)).toMatchObject({ isDimmed: true, statusPill: "Skipped" })
  })

  test("the focused step wins over derived progress", () => {
    expect(resolveActiveStepId({ ...idle, directorRun: {} as never }, "scene")).toBe("scene")
  })

  test("a header is busy exactly when its edge animates", () => {
    const busy = { ...idle, burstsIsBusy: true, castingIsBusy: true, directorIsBusy: true }
    for (const id of STEPS) {
      expect(resolveStepGroupStatus(id, busy).isBusy).toBe(resolveStepBusy(id, busy))
    }
  })
})
