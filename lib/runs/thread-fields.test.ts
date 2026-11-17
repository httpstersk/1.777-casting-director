import { describe, expect, test } from "bun:test"
import { getDefaultStore } from "jotai"

import {
  activeThreadIdAtom,
  castingRunAtom,
  directorTakesAtom,
  threadsListAtom,
} from "@/lib/atoms"
import { createEmptyThread } from "@/lib/storage"

import { isActiveThread, readThreadField, writeThreadField } from "./thread-fields"

const store = getDefaultStore()

function seed() {
  const active = createEmptyThread("t-active")
  const background = createEmptyThread("t-background")
  store.set(threadsListAtom, [active, background])
  store.set(activeThreadIdAtom, "t-active")
  store.set(castingRunAtom, null)
  store.set(directorTakesAtom, [])
  return { active, background }
}

const directingRun = () =>
  ({ status: "directing", variants: [] }) as never

describe("writeThreadField", () => {
  test("writes the atom while the thread is active", () => {
    seed()
    writeThreadField("t-active", "castingRun", directingRun)
    expect(store.get(castingRunAtom)?.status).toBe("directing")
    expect(store.get(threadsListAtom)[0].castingRun).toBeNull()
    expect(isActiveThread("t-active")).toBe(true)
  })

  test("writes the thread record while it generates in the background", () => {
    seed()
    writeThreadField("t-background", "castingRun", directingRun)
    expect(store.get(castingRunAtom)).toBeNull()
    expect(store.get(threadsListAtom)[1].castingRun?.status).toBe("directing")
  })

  test("updaters see whichever store currently owns the thread", () => {
    const { background } = seed()
    const withTake = {
      ...background,
      directorTakes: [
        { id: "take-1", videos: [{ status: "generating", variationNumber: 1 }] },
      ],
    } as never
    store.set(threadsListAtom, [createEmptyThread("t-active"), withTake])

    writeThreadField("t-background", "directorTakes", (prev) =>
      prev.map((take) =>
        take.id === "take-1"
          ? {
              ...take,
              videos: take.videos.map((video) => ({
                ...video,
                status: "ready" as const,
              })),
            }
          : take
      )
    )
    expect(store.get(directorTakesAtom)).toEqual([])
    expect(
      store.get(threadsListAtom)[1].directorTakes[0].videos[0].status
    ).toBe("ready")
    expect(readThreadField("t-background", "directorTakes")).toHaveLength(1)
    expect(readThreadField("t-gone", "directorTakes")).toBeUndefined()
  })

  test("drops writes for a deleted thread", () => {
    seed()
    writeThreadField("t-gone", "castingRun", directingRun)
    expect(store.get(castingRunAtom)).toBeNull()
    expect(
      store.get(threadsListAtom).every((thread) => thread.castingRun === null)
    ).toBe(true)
  })
})
