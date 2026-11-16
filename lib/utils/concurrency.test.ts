import { describe, expect, test } from "bun:test"

import { createConcurrencyLimiter, runWithConcurrency } from "./concurrency"

describe("runWithConcurrency", () => {
  test("fills free slots without waiting for earlier items and keeps result order", async () => {
    const first = Promise.withResolvers<string>()
    const thirdStarted = Promise.withResolvers<void>()
    const started: number[] = []

    const result = runWithConcurrency(
      ["a", "b", "c"],
      2,
      async (item, index) => {
        started.push(index)
        if (index === 0) return first.promise
        if (index === 2) thirdStarted.resolve()
        return item.toUpperCase()
      }
    )

    const initiallyStarted = [...started]
    await thirdStarted.promise
    first.resolve("A")

    expect(initiallyStarted).toEqual([0, 1])
    expect(await result).toEqual(["A", "B", "C"])
  })
})

describe("createConcurrencyLimiter", () => {
  test("reserves a released slot for the oldest queued task", async () => {
    const run = createConcurrencyLimiter(1)
    const first = Promise.withResolvers<void>()
    const second = Promise.withResolvers<void>()
    const started: string[] = []

    const a = run(() => first.promise)
    const b = run(async () => {
      started.push("queued")
      await second.promise
    })

    first.resolve()
    // The first task has released its slot; the queued task has yet to resume.
    await Promise.resolve()
    const c = run(async () => {
      started.push("new")
    })

    await Promise.resolve()
    const whileSecondIsRunning = [...started]
    second.resolve()
    await Promise.all([a, b, c])

    expect(whileSecondIsRunning).toEqual(["queued"])
    expect(started).toEqual(["queued", "new"])
  })
})
