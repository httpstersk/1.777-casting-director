import { describe, expect, test } from "bun:test"

import { beginThreadJob, hasLiveThreadJobs, onThreadJobSettled } from "./live-runs"

describe("onThreadJobSettled", () => {
  test("fires once per released job after updating live job counts", () => {
    let settled = 0
    let seenLiveInListener: boolean | null = null
    const stop = onThreadJobSettled(() => {
      settled += 1
      seenLiveInListener = hasLiveThreadJobs("thread-a")
    })
    const release = beginThreadJob("thread-a")
    expect(settled).toBe(0)
    release()
    release()
    expect(settled).toBe(1)
    expect(seenLiveInListener).toBe(false)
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
