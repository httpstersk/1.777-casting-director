import { describe, expect, test } from "bun:test"

import { SkillName } from "./constants"
import {
  buildDirectorChatSystemPrompt,
  buildEpicDirectorSystemPrompt,
  resolveDirectorSkillName,
} from "./prompts"

const base = {
  characterLabels: ["Casey"],
  durationSeconds: 15,
  frames: [{ burstId: "E" as const, caption: "kitchen", timestampSeconds: 1 }],
  skillInstructions: "SKILLS",
}

describe("director skill resolution", () => {
  test("only Muse Video 2 uses the Muse director skill", () => {
    expect(resolveDirectorSkillName("muse-video-2")).toBe(
      SkillName.MuseVideoDirector
    )
    for (const model of ["seedance-2.5", "happy-wan", "kling-4.5", undefined] as const) {
      expect(resolveDirectorSkillName(model)).toBe(SkillName.Shotcaller)
    }
  })

  test("Muse Video 2 director prompt names the eight sections, not the 16 slots", () => {
    const prompt = buildEpicDirectorSystemPrompt({ ...base, videoModel: "muse-video-2" })
    expect(prompt).toContain('skillName: "muse-video-2-director"')
    expect(prompt).toContain("TIMED SHOTS")
    expect(prompt).not.toContain("Slot 1")
    expect(prompt).not.toContain("DO NOT DEVIATE")
    expect(prompt).not.toContain("THE SCRIPT")
  })

  test("other models keep the Shotcaller prompt", () => {
    const prompt = buildEpicDirectorSystemPrompt({ ...base, videoModel: "seedance-2.5" })
    expect(prompt).toBe(buildEpicDirectorSystemPrompt(base))
    expect(prompt).toContain('skillName: "shotcaller-v2"')
    expect(prompt).toContain("DO NOT DEVIATE")
  })

  test("chat prompt follows the selected model", () => {
    const takes = [{ takeNumber: 1, videos: [] }]
    const muse = buildDirectorChatSystemPrompt({ ...base, takes, videoModel: "muse-video-2" })
    expect(muse).toContain('skillName: "muse-video-2-director"')
    expect(muse).toContain("You directed Muse Video 2 drafts")
    const def = buildDirectorChatSystemPrompt({ ...base, takes })
    expect(def).toContain('skillName: "shotcaller-v2"')
    expect(def).toContain("You directed Seedance 2.5 drafts")
  })
})
