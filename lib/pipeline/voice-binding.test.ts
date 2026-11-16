import { describe, expect, test } from "bun:test"

import { applyVoiceBindings } from "./voice-binding"

const voices = [
  { audioNumber: 1, imageNumber: 1, label: "Character 01" },
  { audioNumber: 2, imageNumber: 2, label: "Mara" },
]

const prompt = [
  "SCENE CONTEXT",
  "A pier.",
  "",
  "ACTIVE REFERENCES",
  "",
  "Character 01: @Image1 — face only.",
  "",
  "Mara: @Image2 — face only.",
  "",
  "LOCATION MAP",
  "Foreground rail.",
].join("\n")

describe("applyVoiceBindings", () => {
  test("leaves the prompt alone when nobody has a voice", () => {
    expect(applyVoiceBindings(prompt, [])).toBe(prompt)
  })

  test("inserts one line per voice after Active References", () => {
    const result = applyVoiceBindings(prompt, voices)
    const lines = result.split("\n")
    expect(lines).toContain("VOICE REFERENCES")
    expect(result).toContain("Character 01 voice: @Audio1")
    expect(result).toContain("the speaking voice of Mara: @Image2")
    expect(result.indexOf("Mara: @Image2")).toBeLessThan(
      result.indexOf("VOICE REFERENCES")
    )
    expect(result.indexOf("VOICE REFERENCES")).toBeLessThan(
      result.indexOf("LOCATION MAP")
    )
    expect(result.endsWith("Foreground rail.")).toBe(true)
  })

  test("appends the block when Active References is missing", () => {
    const result = applyVoiceBindings("SCENE CONTEXT\nA pier.", voices)
    expect(result.startsWith("SCENE CONTEXT\nA pier.")).toBe(true)
    expect(result).toContain("VOICE REFERENCES")
    expect(result).toContain("@Audio2")
  })

  test("appends when Active References is the last section", () => {
    const result = applyVoiceBindings(
      "ACTIVE REFERENCES\nCharacter 01: @Image1",
      voices
    )
    expect(result.indexOf("VOICE REFERENCES")).toBeGreaterThan(
      result.indexOf("Character 01: @Image1")
    )
  })

  test("never doubles an existing block", () => {
    const once = applyVoiceBindings(prompt, voices)
    const twice = applyVoiceBindings(once, voices)
    expect(twice).toBe(once)
  })
})
