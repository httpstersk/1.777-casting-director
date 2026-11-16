import { describe, expect, test } from "bun:test"

import { allocateVoiceSeconds } from "./voice-budget"

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

describe("allocateVoiceSeconds", () => {
  test("a single clip keeps its length up to the budget", () => {
    expect(allocateVoiceSeconds([12])).toEqual([12])
    expect(allocateVoiceSeconds([30])).toEqual([30])
  })

  test("clips that fit together stay whole", () => {
    expect(allocateVoiceSeconds([5, 8, 10])).toEqual([5, 8, 10])
  })

  test("ten long clips share the budget evenly", () => {
    const result = allocateVoiceSeconds(Array(10).fill(30))
    expect(result.every((seconds) => Math.abs(seconds - 3) < 1e-9)).toBe(true)
    expect(sum(result)).toBeLessThanOrEqual(30 + 1e-9)
  })

  test("short clips stay whole and long clips split what is left", () => {
    const result = allocateVoiceSeconds([4, 30, 30])
    expect(result[0]).toBe(4)
    expect(result[1]).toBeCloseTo(13)
    expect(result[2]).toBeCloseTo(13)
    expect(sum(result)).toBeCloseTo(30)
  })

  test("keeps input order and never exceeds a clip's own length", () => {
    const durations = [30, 2, 20, 2.5, 30]
    const result = allocateVoiceSeconds(durations)
    result.forEach((seconds, index) =>
      expect(seconds).toBeLessThanOrEqual(durations[index] + 1e-9)
    )
    expect(result[1]).toBe(2)
    expect(result[3]).toBe(2.5)
    expect(sum(result)).toBeLessThanOrEqual(30 + 1e-9)
  })

  test("no clips", () => {
    expect(allocateVoiceSeconds([])).toEqual([])
  })
})
