import { describe, expect, test } from "bun:test"

import {
  canAssetTransition,
  isBurstReady,
  resolveAttempt,
} from "./asset-machine"
import {
  canRunTransition,
  isRunInFlight,
  RUN_STATUSES,
  settleRun,
} from "./run-machine"

type Tile = { error?: string; startedAt?: number; status: "error" | "generating" | "ready" }

describe("run machine", () => {
  test("in-flight is exactly waiting, directing, generating", () => {
    const flying = RUN_STATUSES.filter((status) => isRunInFlight({ status }))
    expect(flying).toEqual(["waiting", "directing", "generating"])
    expect(isRunInFlight(null)).toBe(false)
  })

  test("settled runs have no successors", () => {
    expect(canRunTransition("done", "generating")).toBe(false)
    expect(canRunTransition("generating", "done")).toBe(true)
  })

  test("settleRun errors pending tiles and finishes a run that has tiles", () => {
    const tiles: Tile[] = [{ status: "ready" }, { startedAt: 1, status: "generating" }]
    const result = settleRun(tiles, "boom")
    expect(result.status).toBe("done")
    expect(result.items.map((tile) => tile.status)).toEqual(["ready", "error"])
    expect(result.items[1].error).toBe("boom")
  })

  test("settleRun errors a run with no tiles", () => {
    const result = settleRun<Tile>([], "boom")
    expect(result.status).toBe("error")
    expect(result.error).toBe("boom")
  })
})

describe("asset machine", () => {
  test("a retry is only legal from error or ready", () => {
    expect(canAssetTransition("error", "generating")).toBe(true)
    expect(canAssetTransition("generating", "generating")).toBe(false)
  })

  test("a late retry result does not overwrite a newer attempt", () => {
    const current: Tile = { startedAt: 200, status: "generating" }
    const stale = resolveAttempt(current, 100, () => ({ status: "ready" }))
    expect(stale).toBe(current)
    const fresh = resolveAttempt(current, 200, () => ({ status: "ready" }))
    expect(fresh.status).toBe("ready")
  })

  test("ready needs a url", () => {
    expect(isBurstReady({ status: "ready" } as never)).toBe(false)
    expect(isBurstReady({ status: "ready", videoUrl: "/v" } as never)).toBe(true)
  })
})
