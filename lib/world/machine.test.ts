import { describe, expect, test } from "bun:test"

import type { WorldState } from "@/lib/pipeline/types"

import {
  canWorldTransition,
  captionDone,
  dismissMeshFailure,
  EMPTY_WORLD,
  failWorld,
  isWorldRunning,
  meshDone,
  poseDone,
  retryWorldStage,
  splatDone,
  startWorld,
  startWorldBuild,
  startWorldMesh,
  viewsDone,
  WORLD_RUNNING_STATUSES,
  WORLD_STATUSES,
  WORLD_TRANSITIONS,
} from "./machine"
import { resolveWorldView } from "./view"

const camera = { fov: 50 } as never
const start = () =>
  startWorld(null, {
    brief: undefined,
    buildRefined: false,
    idempotencyKey: "k0",
    matchStill: true,
    now: 1,
    sceneStillUrl: "/generated/a.png",
  }) as WorldState

function finishedWorld(): WorldState {
  let w = start()
  w = captionDone(w, { now: 2, prompt: "p" })
  w = poseDone(w, { idempotencyKey: "k1", now: 3, sourceCamera: camera })
  w = viewsDone(w, [{ id: "v0", isExcluded: false, url: "/v0.png" }])
  w = { ...w, poseOperationId: "pose", viewsOperationId: "views" }
  const building = startWorldBuild(w, { buildRefined: false, idempotencyKey: "k2", now: 4 }) as WorldState
  return splatDone({ ...building, splatOperationId: "splat" }, "/splat.spz")
}

describe("world machine", () => {
  test("every transition target is a known status and running statuses are in the table", () => {
    for (const from of WORLD_STATUSES) {
      for (const to of WORLD_TRANSITIONS[from]) {
        expect(WORLD_STATUSES.includes(to)).toBe(true)
      }
    }
    expect(WORLD_RUNNING_STATUSES.every((s) => WORLD_STATUSES.includes(s))).toBe(true)
  })

  test("happy path reaches done", () => {
    const w = finishedWorld()
    expect(w.status).toBe("done")
    expect(w.splatUrl).toBe("/splat.spz")
  })

  test("cannot start while running; start over works from error", () => {
    const w = start()
    expect(isWorldRunning(w)).toBe(true)
    expect(startWorld(w, { brief: undefined, buildRefined: false, idempotencyKey: "x", matchStill: true, now: 1, sceneStillUrl: "/s" })).toBeNull()
    const failed = failWorld(w, { kind: "request", message: "boom" })
    expect(failed.status).toBe("error")
    expect(canWorldTransition("error", "captioning")).toBe(true)
    expect(startWorld(failed, { brief: undefined, buildRefined: false, idempotencyKey: "x", matchStill: true, now: 1, sceneStillUrl: "/s" })?.status).toBe("captioning")
  })

  test("late results for a stage the world already left are ignored", () => {
    const w = start()
    expect(splatDone(w, "/x")).toBe(w)
    expect(meshDone(w, "/x")).toBe(w)
    expect(viewsDone(w, [])).toBe(w)
  })

  test("retry of an operation failure resubmits with a new key and clears the operation id", () => {
    let w = finishedWorld()
    w = startWorldMesh(w, { idempotencyKey: "k3", now: 5 }) as WorldState
    w = { ...w, meshOperationId: "mesh-op" }
    w = failWorld(w, { kind: "operation", message: "rejected" })
    const retried = retryWorldStage(w, { idempotencyKey: "k4", now: 6 }) as WorldState
    expect(retried.status).toBe("meshing")
    expect(retried.meshOperationId).toBeNull()
    expect(retried.idempotencyKey).toBe("k4")
    expect(retried.error).toBeUndefined()
  })

  test("retry of a request failure keeps the saved operation and key", () => {
    let w = finishedWorld()
    w = startWorldMesh(w, { idempotencyKey: "k3", now: 5 }) as WorldState
    w = { ...w, meshOperationId: "mesh-op" }
    w = failWorld(w, { kind: "request", message: "network" })
    const retried = retryWorldStage(w, { idempotencyKey: "NEW", now: 6 }) as WorldState
    expect(retried.meshOperationId).toBe("mesh-op")
    expect(retried.idempotencyKey).toBe("k3")
  })

  test("a failed mesh keeps the splat on screen and can be dismissed", () => {
    let w = finishedWorld()
    w = startWorldMesh(w, { idempotencyKey: "k3", now: 5 }) as WorldState
    expect(resolveWorldView(w, { buildCostLabel: "$0.50", sceneStill: "/generated/a.png" }).stage).toBe("viewer")
    w = failWorld(w, { kind: "operation", message: "mesh failed" })
    const view = resolveWorldView(w, { buildCostLabel: "$0.50", sceneStill: "/generated/a.png" })
    expect(view.stage).toBe("viewer")
    expect(view.canDismissMeshFailure).toBe(true)
    const dismissed = dismissMeshFailure(w) as WorldState
    expect(dismissed.status).toBe("done")
    expect(dismissed.splatUrl).toBe("/splat.spz")
    expect(dismissed.error).toBeUndefined()
  })

  test("a failed build shows the error with start over, not a viewer", () => {
    let w = finishedWorld()
    w = startWorldBuild(w, { buildRefined: false, idempotencyKey: "k5", now: 7 }) as WorldState
    w = failWorld(w, { kind: "request", message: "x" })
    const view = resolveWorldView(w, { buildCostLabel: "$0.50", sceneStill: "/generated/a.png" })
    expect(view.stage).toBe("error")
    expect(view.canStartOver).toBe(true)
    expect(dismissMeshFailure(w)).toBeNull()
  })

  test("build needs at least one kept view", () => {
    let w = start()
    w = captionDone(w, { now: 2, prompt: "p" })
    w = poseDone(w, { idempotencyKey: "k", now: 3, sourceCamera: camera })
    w = viewsDone(w, [{ id: "v0", isExcluded: true, url: "/v" }])
    expect(startWorldBuild(w, { buildRefined: false, idempotencyKey: "k", now: 1 })).toBeNull()
  })

  test("idle world view", () => {
    const view = resolveWorldView(null, { buildCostLabel: "$0.50", sceneStill: null })
    expect(view.stage).toBe("empty")
    expect(view.action.disabled).toBe(true)
    expect(EMPTY_WORLD.status).toBe("idle")
  })
})
