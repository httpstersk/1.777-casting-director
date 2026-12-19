import { describe, expect, test } from "bun:test"

import { beginThreadJob, hasLiveThreadJobs, onThreadJobSettled } from "./live-runs"

describe("onThreadJobSettled", () => {
  test("fires once per released job and not on a double release", () => {
    let settled = 0
    const stop = onThreadJobSettled(() => {
      settled += 1
    })
    const release = beginThreadJob("thread-a")
    expect(settled).toBe(0)
    release()
    release()
    expect(settled).toBe(1)
    expect(hasLiveThreadJobs("thread-a")).toBe(false)
    stop()
  })

  test("stops firing after unsubscribe", () => {
    let settled = 0
    const stop = onThreadJobSettled(() => {
      settled += 1
    })
    stop()
    beginThreadJob("thread-b")()
    expect(settled).toBe(0)
  })
})
