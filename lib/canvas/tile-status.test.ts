import { describe, expect, test } from "bun:test"

import { resolveTileStatus } from "./tile-status"

const base = { asset: null, isPrePlan: false, isReady: false }

describe("resolveTileStatus", () => {
  test("ready beats everything", () => {
    expect(
      resolveTileStatus({ ...base, asset: { status: "generating" }, isPrePlan: true, isReady: true })
    ).toBe("ready")
  })
  test("generating beats pre-plan beats error", () => {
    expect(resolveTileStatus({ ...base, asset: { status: "generating" }, isPrePlan: true })).toBe("generating")
    expect(resolveTileStatus({ ...base, asset: { status: "error" }, isPrePlan: true })).toBe("directing")
    expect(resolveTileStatus({ ...base, asset: { status: "error" } })).toBe("error")
  })
  test("a run error shows only where no tile exists", () => {
    expect(resolveTileStatus({ ...base, runError: true })).toBe("error")
    expect(resolveTileStatus({ ...base, asset: { status: "ready" }, runError: true })).toBe("idle")
  })
  test("idle otherwise", () => {
    expect(resolveTileStatus(base)).toBe("idle")
  })
})
