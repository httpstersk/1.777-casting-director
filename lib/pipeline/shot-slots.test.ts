import { describe, expect, test } from "bun:test"

import {
  moveShot,
  reconcileShotSlots,
  reorderShots,
  resolveShotDropIndex,
} from "./shot-slots"
import type { ShotListItem } from "./types"

function makeShot(id: string, frameUrl?: string): ShotListItem {
  return {
    action: `Action ${id}`,
    camera: "",
    dialogue: "",
    durationSeconds: 3,
    frameUrl,
    id,
  }
}

describe("reorderShots", () => {
  test("moves a shot forward across multiple slots while preserving others", () => {
    const shots = [makeShot("a"), makeShot("b"), makeShot("c"), makeShot("d")]
    const reordered = reorderShots(shots, 0, 2)
    expect(reordered.map((shot) => shot.id)).toEqual(["b", "c", "a", "d"])
    expect(shots.map((shot) => shot.id)).toEqual(["a", "b", "c", "d"])
  })

  test("moves a shot backward across rows", () => {
    const shots = [
      makeShot("a"),
      makeShot("b"),
      makeShot("c"),
      makeShot("d"),
      makeShot("e"),
    ]
    const reordered = reorderShots(shots, 4, 1)
    expect(reordered.map((shot) => shot.id)).toEqual(["a", "e", "b", "c", "d"])
  })

  test("returns the same reference for no-op or out-of-bounds indices", () => {
    const shots = [makeShot("a"), makeShot("b")]
    expect(reorderShots(shots, 1, 1)).toBe(shots)
    expect(reorderShots(shots, -1, 0)).toBe(shots)
    expect(reorderShots(shots, 0, 2)).toBe(shots)
  })
})

describe("moveShot", () => {
  test("shifts a shot by delta and clamps boundaries as no-ops", () => {
    const shots = [makeShot("a"), makeShot("b"), makeShot("c")]
    expect(moveShot(shots, "b", -1).map((shot) => shot.id)).toEqual([
      "b",
      "a",
      "c",
    ])
    expect(moveShot(shots, "b", 1).map((shot) => shot.id)).toEqual([
      "a",
      "c",
      "b",
    ])
    expect(moveShot(shots, "a", -1)).toBe(shots)
    expect(moveShot(shots, "c", 1)).toBe(shots)
    expect(moveShot(shots, "missing", 1)).toBe(shots)
  })
})

describe("reconcileShotSlots order preservation", () => {
  test("keeps user-reordered shots in their new order when reconciling", () => {
    const initial = [
      makeShot("s1", "/still-1.jpg"),
      makeShot("s2", "/still-2.jpg"),
      makeShot("s3", "/still-3.jpg"),
    ]
    const reordered = reorderShots(initial, 2, 0)
    const reconciled = reconcileShotSlots(
      reordered,
      ["/still-1.jpg", "/still-2.jpg", "/still-3.jpg"],
      15
    )
    expect(reconciled.map((shot) => shot.id)).toEqual(["s3", "s1", "s2"])
  })
})

describe("resolveShotDropIndex", () => {
  test("resolves insertion slot across columns and rows and skips no-ops", () => {
    expect(resolveShotDropIndex(0, 0, "before")).toBeNull()
    expect(resolveShotDropIndex(0, 1, "before")).toBeNull()
    expect(resolveShotDropIndex(1, 0, "after")).toBeNull()

    expect(resolveShotDropIndex(0, 1, "after")).toBe(1)
    expect(resolveShotDropIndex(0, 2, "before")).toBe(1)
    expect(resolveShotDropIndex(0, 2, "after")).toBe(2)
    expect(resolveShotDropIndex(3, 1, "before")).toBe(1)
    expect(resolveShotDropIndex(3, 1, "after")).toBe(2)
    expect(resolveShotDropIndex(1, 0, "before")).toBe(0)
  })
})
