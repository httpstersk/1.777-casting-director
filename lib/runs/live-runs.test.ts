import { describe, expect, test } from "bun:test"

import { beginThreadJob, hasLiveThreadJobs } from "./live-runs"

describe("live thread jobs", () => {
  test("a thread is live until every job releases", () => {
    const endA = beginThreadJob("t-live-a")
    const endB = beginThreadJob("t-live-a")
    expect(hasLiveThreadJobs("t-live-a")).toBe(true)
    endA()
    expect(hasLiveThreadJobs("t-live-a")).toBe(true)
    endB()
    expect(hasLiveThreadJobs("t-live-a")).toBe(false)
  })

  test("releasing twice is safe and threads are independent", () => {
    const end = beginThreadJob("t-live-b")
    end()
    end()
    expect(hasLiveThreadJobs("t-live-b")).toBe(false)
    expect(hasLiveThreadJobs("t-live-c")).toBe(false)
  })
})
