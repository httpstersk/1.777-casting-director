import { describe, expect, test } from "bun:test"

import { applyVoiceBindings } from "./voice-binding"

const voices = [{ audioNumber: 1, imageNumber: 1, label: "Casey" }]

const musePrompt = [
  "SCENE: a kitchen.",
  "",
  "LIGHTING + COLOUR: window key.",
  "",
  "IMAGE REFERENCES:",
  "@Image1: the woman in the olive coat.",
  "",
  "TIMED SHOTS: 1 continuous shot.",
  "",
  "SOUND + CONSTRAINTS: diegetic only.",
].join("\n")

describe("applyVoiceBindings", () => {
  test("inserts the block between IMAGE REFERENCES and TIMED SHOTS", () => {
    const out = applyVoiceBindings(musePrompt, voices)
    const lines = out.split("\n")
    const block = lines.indexOf("VOICE REFERENCES")
    expect(block).toBeGreaterThan(lines.indexOf("IMAGE REFERENCES:"))
    expect(block).toBeLessThan(lines.findIndex((l) => l.startsWith("TIMED SHOTS:")))
  })

  test("a second pass does not double or truncate", () => {
    const once = applyVoiceBindings(musePrompt, voices)
    const twice = applyVoiceBindings(once, voices)
    expect(twice).toBe(once)
    expect(twice).toContain("LIGHTING + COLOUR: window key.")
    expect(twice).toContain("SOUND + CONSTRAINTS: diegetic only.")
  })

  test("ASSETS prompts still bind after ASSETS", () => {
    const out = applyVoiceBindings("CAMERA: x\n\nASSETS:\n<Character> = @char_sheet_a\n\nGEOMETRY MAP: y", voices)
    expect(out.indexOf("VOICE REFERENCES")).toBeGreaterThan(out.indexOf("ASSETS:"))
    expect(out.indexOf("VOICE REFERENCES")).toBeLessThan(out.indexOf("GEOMETRY MAP:"))
  })
})
