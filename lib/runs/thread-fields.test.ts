import { describe, expect, test } from "bun:test"

import { createEmptyThread } from "@/lib/storage"

import { updateBackgroundThreadField } from "./thread-fields"

describe("updateBackgroundThreadField", () => {
  test("preserves the existing list when a background event makes no change", () => {
    const thread = createEmptyThread("background")
    const threads = [thread]

    const result = updateBackgroundThreadField(
      threads,
      thread.id,
      "burstRun",
      (current) => current
    )

    expect(result.threads).toBe(threads)
    expect(result.updated).toBeUndefined()
  })

  test("replaces only the targeted thread when the field changes", () => {
    const target = createEmptyThread("target")
    const other = createEmptyThread("other")
    const threads = [target, other]
    const run = { bursts: [], status: "waiting" as const }

    const result = updateBackgroundThreadField(
      threads,
      target.id,
      "burstRun",
      () => run
    )

    expect(result.threads).not.toBe(threads)
    expect(result.updated).toMatchObject({ burstRun: run, id: target.id })
    expect(result.threads[0]).toBe(result.updated)
    expect(result.threads[1]).toBe(other)
  })
})
