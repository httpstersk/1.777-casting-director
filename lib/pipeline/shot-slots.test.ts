import { expect, test } from "bun:test"

import { SHOT_LIST_MAX_SHOTS } from "./constants"
import { reconcileShotSlots, shotNeedsDraft } from "./shot-slots"
import type { ShotListItem } from "./types"

const shot: ShotListItem = {
  action: "A character enters the room.",
  camera: "Wide shot",
  dialogue: "",
  durationSeconds: 3,
  id: "shot-1",
}

test("manual redraft revisits drafted slots and respects edited shots", () => {
  const drafted = { ...shot, autoFor: "/still.jpg", frameUrl: "/still.jpg" }
  expect(shotNeedsDraft(drafted, "/still.jpg")).toBe(false)
  expect(shotNeedsDraft(drafted, "/still.jpg", true)).toBe(true)
  expect(
    shotNeedsDraft({ ...drafted, isEdited: true }, "/still.jpg", true)
  ).toBe(false)
})

test("selecting more stills respects the shot limit and retains manual shots", () => {
  const manual = Array.from(
    { length: SHOT_LIST_MAX_SHOTS - 1 },
    (_, index) => ({
      ...shot,
      id: `manual-${index}`,
      isEdited: true,
    })
  )
  const shots = reconcileShotSlots(manual, ["/a.jpg", "/b.jpg"], 30)

  expect(shots.length).toBe(SHOT_LIST_MAX_SHOTS)
  expect(shots.slice(1)).toEqual(manual)
  expect(shots[0]?.frameUrl).toBe("/a.jpg")
})
