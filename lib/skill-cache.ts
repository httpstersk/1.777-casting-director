import fs from "node:fs/promises"
import path from "node:path"

import { tool } from "ai"
import { z } from "zod"

import { SkillName, type SkillNameValue } from "@/lib/pipeline/constants"

const SKILLS_DIRECTORY = path.join(process.cwd(), ".skills")
const VALID_SKILL_NAMES = new Set<string>(Object.values(SkillName))

// Cache per-skill markdown reads lazily so importing never touches disk, and
// evict rejected entries so transient filesystem errors are retried next call.
const skillContentCache = new Map<SkillNameValue, Promise<string>>()

function isValidSkillName(value: string): value is SkillNameValue {
  return VALID_SKILL_NAMES.has(value)
}

/**
 * Loads the raw Markdown content of `.skills/<skillName>/SKILL.md`, caching
 * the in-flight/resolved promise across agent runs.
 */
export function loadSkillMarkdown(skillName: SkillNameValue): Promise<string> {
  if (!isValidSkillName(skillName)) {
    return Promise.reject(new Error(`Unknown studio skill: ${skillName}`))
  }

  const cached = skillContentCache.get(skillName)
  if (cached) return cached

  const filePath = path.join(SKILLS_DIRECTORY, skillName, "SKILL.md")
  const pending = fs.readFile(filePath, "utf8").catch((error: unknown) => {
    skillContentCache.delete(skillName)
    throw error
  })
  skillContentCache.set(skillName, pending)
  return pending
}

/**
 * Loads one or more static studio skills in parallel and wraps each in a
 * `<skill name="...">` block suitable for inline inclusion in a system prompt.
 */
export async function loadSkillInstructions(
  skillNames: readonly SkillNameValue[]
): Promise<string> {
  const uniqueNames = [...new Set(skillNames)]
  const contents = await Promise.all(
    uniqueNames.map(async (name) => {
      const markdown = await loadSkillMarkdown(name)
      return `<skill name="${name}">\n${markdown.trim()}\n</skill>`
    })
  )
  return contents.join("\n\n")
}

/**
 * Creates a lightweight AI SDK `skill` tool restricted to `allowedSkills`.
 * Used by interactive chat so casual turns do not pay the full skill prompt
 * cost until the model prepares a revision proposal.
 */
export function createSkillLoaderTool(allowedSkills: readonly SkillNameValue[]) {
  const allowedSet = new Set<string>(allowedSkills)
  const [first, ...rest] = allowedSkills
  if (!first) {
    throw new Error("createSkillLoaderTool requires at least one skill.")
  }

  return tool({
    description:
      "Loads the full SKILL.md reference guide for a named studio skill.",
    execute: async ({ skillName }: { skillName: string }) => {
      if (!allowedSet.has(skillName) || !isValidSkillName(skillName)) {
        throw new Error(
          `Skill "${skillName}" is not available in this session.`
        )
      }
      return loadSkillMarkdown(skillName)
    },
    inputSchema: z.object({
      skillName: z.enum([first, ...rest] as [
        SkillNameValue,
        ...SkillNameValue[],
      ]),
    }),
  })
}
