import { describe, expect, test } from "bun:test"

import type { PrevizState } from "@/lib/pipeline/types"

import { isPrevizSnapshotCurrent } from "./machine"
import { getPrevizSnapshotKey } from "./snapshot"

function createPreviz(): PrevizState {
  return {
    addedSetPieces: [],
    assets: [],
    blockingCamera: null,
    edits: {},
    hiddenIds: [],
    layout: {
      camera: {
        fov: 45,
        position: { x: 0, y: 1.6, z: 4 },
        target: { x: 0, y: 1, z: 0 },
      },
      floorDepth: 8,
      floorWidth: 8,
      placements: [],
      setPieces: [],
    },
    removedIds: [],
    status: "done",
    useInBursts: true,
  }
}

describe("previz snapshot revisions", () => {
  test("accepts only a frame saved for the current world revision", () => {
    const previz = createPreviz()
    const snapshotKey = getPrevizSnapshotKey(previz, false)
    const current = {
      ...previz,
      snapshotKey: snapshotKey ?? undefined,
      snapshotUrl: "/generated/t1/previz/frame.jpg",
    }
    const edited = {
      ...current,
      edits: {
        chair: {
          position: { x: 1, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
        },
      },
    }

    expect(isPrevizSnapshotCurrent(current, snapshotKey)).toBe(true)
    expect(
      isPrevizSnapshotCurrent(edited, getPrevizSnapshotKey(edited, false))
    ).toBe(false)
  })

  test("invalidates a frame when fidelity changes", () => {
    const previz = createPreviz()
    expect(getPrevizSnapshotKey(previz, false)).not.toBe(
      getPrevizSnapshotKey(previz, true)
    )
  })
})
