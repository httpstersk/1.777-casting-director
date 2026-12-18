import { describe, expect, test } from "bun:test"

import {
  applyVideoSheetBindings,
  applyVoiceBindings,
} from "./voice-binding"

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

  test("inserts VOICE REFERENCES between ASSETS and LEFT PANEL in split-screen video sheet prompts", () => {
    const splitVideoSheetPrompt = [
      "CAMERA AND LOOK: 50/50 vertical split-screen.",
      "",
      "ASSETS:",
      "@Image1 character sheet. Voice: the attached voice reference.",
      "",
      "LEFT PANEL (TALKING CLOSE-UP): character speaks calmly.",
      "",
      "RIGHT PANEL (SILENT TURNAROUND): full-body 360 turnaround without speaking.",
      "",
      "SOUND AND LOCKS: dry voice left, subtle foley right.",
    ].join("\n")

    const out = applyVoiceBindings(splitVideoSheetPrompt, voices)
    expect(out.indexOf("VOICE REFERENCES")).toBeGreaterThan(out.indexOf("ASSETS:"))
    expect(out.indexOf("VOICE REFERENCES")).toBeLessThan(
      out.indexOf("LEFT PANEL (TALKING CLOSE-UP):")
    )
    expect(out).toContain("uses this voice's timbre, pitch, and accent.")
  })

  test("overrides the sample accent while keeping vocal timbre and pitch when voiceAccent is set", () => {
    const out = applyVoiceBindings(musePrompt, [
      { audioNumber: 1, imageNumber: 1, label: "Casey", voiceAccent: "Scottish" },
    ])
    expect(out).toContain(
      "@Audio1 — the speaking voice of @Image1. Every line @Image1 speaks uses this voice's vocal timbre and pitch, spoken with a natural Scottish accent (overriding the sample's original accent)."
    )
    expect(out).not.toContain("uses this voice's timbre, pitch, and accent.")
  })
})

describe("applyVideoSheetBindings", () => {
  const videoSheets = [
    { imageNumber: 1, label: "Casey", videoNumber: 1 },
  ]

  test("inserts CHARACTER VIDEO REFERENCES after VOICE REFERENCES when present", () => {
    const withVoice = applyVoiceBindings(musePrompt, voices)
    const withVideo = applyVideoSheetBindings(withVoice, videoSheets)
    const lines = withVideo.split("\n")
    const voiceIndex = lines.indexOf("VOICE REFERENCES")
    const videoIndex = lines.indexOf("CHARACTER VIDEO REFERENCES")
    const timedIndex = lines.findIndex((line) =>
      line.startsWith("TIMED SHOTS:")
    )

    expect(videoIndex).toBeGreaterThan(voiceIndex)
    expect(videoIndex).toBeLessThan(timedIndex)
    expect(withVideo).toContain("@Video1 — character video sheet for @Image1.")
    expect(withVideo).toContain(
      "Ignore @Video1's split-screen layout, dark studio backdrop, studio lighting, and turnaround staging."
    )
  })

  test("inserts after ASSETS when no VOICE REFERENCES block is present and stays idempotent", () => {
    const base =
      "CAMERA: x\n\nASSETS:\n<Character> = @Image1\n\nGEOMETRY MAP: y"
    const once = applyVideoSheetBindings(base, videoSheets)
    const twice = applyVideoSheetBindings(once, videoSheets)

    expect(once.indexOf("CHARACTER VIDEO REFERENCES")).toBeGreaterThan(
      once.indexOf("ASSETS:")
    )
    expect(once.indexOf("CHARACTER VIDEO REFERENCES")).toBeLessThan(
      once.indexOf("GEOMETRY MAP:")
    )
    expect(twice).toBe(once)
  })
})
