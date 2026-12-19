import { describe, expect, test } from "bun:test"

import { pollJob } from "./job"

interface Job {
  done: boolean
}

describe("pollJob", () => {
  test("times out when the job never settles", async () => {
    await expect(
      pollJob<Job>({
        cancel: async () => {},
        fetchNext: async () => ({ done: false }),
        initial: { done: false },
        label: "Test provider",
        pollIntervalMs: 1,
        settle: (job) => job.done,
        timeoutMs: 10,
      })
    ).rejects.toThrow("Timed out waiting for Test provider.")
  })

  test("cancels the remote job when the caller aborts", async () => {
    const controller = new AbortController()
    let cancelled = 0
    const promise = pollJob<Job>({
      abortSignal: controller.signal,
      cancel: async () => {
        cancelled += 1
      },
      fetchNext: async () => ({ done: false }),
      initial: { done: false },
      label: "Test provider",
      pollIntervalMs: 10,
      settle: (job) => job.done,
      timeoutMs: 10_000,
    })
    controller.abort(new Error("stop"))
    await expect(promise).rejects.toThrow("stop")
    expect(cancelled).toBe(1)
  })
})
