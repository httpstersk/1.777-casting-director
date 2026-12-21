import { describe, expect, test } from "bun:test"

import { SkillName, type SkillNameValue } from "@/lib/pipeline/constants"

import {
  createSkillLoaderTool,
  loadSkillInstructions,
  loadSkillMarkdown,
} from "./skill-cache"

describe("skill-cache", () => {
  test("loads every SkillName from disk and caches repeated calls", async () => {
    for (const skillName of Object.values(SkillName)) {
      const first = loadSkillMarkdown(skillName)
      const second = loadSkillMarkdown(skillName)
      expect(second).toBe(first)
      const content = await first
      expect(content.trim().length).toBeGreaterThan(100)
    }
  })

  test("rejects unknown and path-traversal skill names", async () => {
    await expect(
      loadSkillMarkdown("../package.json" as SkillNameValue)
    ).rejects.toThrow(/Unknown studio skill/)
    await expect(
      loadSkillMarkdown("nonexistent-skill" as SkillNameValue)
    ).rejects.toThrow(/Unknown studio skill/)
  })

  test("loadSkillInstructions deduplicates and wraps skill blocks", async () => {
    const combined = await loadSkillInstructions([
      SkillName.ShotListPlanner,
      SkillName.ShotListFormat,
      SkillName.ShotListPlanner,
    ])
    const plannerOccurrences =
      combined.match(/<skill name="shot-list-planner">/g)?.length ?? 0
    const formatOccurrences =
      combined.match(/<skill name="shot-list-format">/g)?.length ?? 0
    expect(plannerOccurrences).toBe(1)
    expect(formatOccurrences).toBe(1)
    expect(combined).toContain("</skill>")
  })

  test("createSkillLoaderTool loads allowed skills and rejects disallowed ones", async () => {
    const skillTool = createSkillLoaderTool([SkillName.VoiceDesign])
    const execute = skillTool.execute!
    const loaded = await execute(
      { skillName: SkillName.VoiceDesign },
      { context: {}, messages: [], toolCallId: "t1" }
    )
    expect(typeof loaded).toBe("string")
    expect((loaded as string).trim().length).toBeGreaterThan(100)

    await expect(
      Promise.resolve().then(() =>
        execute(
          { skillName: SkillName.SceneDirectorSeedance },
          { context: {}, messages: [], toolCallId: "t2" }
        )
      )
    ).rejects.toThrow(/not available/)
  })
})
