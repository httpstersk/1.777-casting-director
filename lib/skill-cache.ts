import { experimental_createSkillTool as createSkillTool } from "bash-tool"

// Keep discovery lazy so importing the agent never touches the skill files.
const discovery = new Map<string, ReturnType<typeof createSkillTool>>()
const SKILLS_DIRECTORY = ".skills"

/** Discovers the skill index once, then shares the same promise across agents. */
export function getSkillTool() {
  const cached = discovery.get(SKILLS_DIRECTORY)
  if (cached) return cached

  const pending = createSkillTool({ skillsDirectory: SKILLS_DIRECTORY })
  discovery.set(SKILLS_DIRECTORY, pending)
  return pending
}

/** Concrete type of the `skill` tool returned by {@link getSkillTool}. */
export type SkillTool = Awaited<ReturnType<typeof getSkillTool>>["skill"]
