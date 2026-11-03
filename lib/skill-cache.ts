import { experimental_createSkillTool as createSkillTool } from "bash-tool"

/** Cached promise for the singleton skill discovery result. */
let cached: ReturnType<typeof createSkillTool> | null = null

/**
 * Discovers skills in `.skills/` once and caches the result for the
 * lifetime of the process. Subsequent calls return the same promise.
 *
 * @returns The discovered `skill` tool, file map, and system instructions.
 */
export function getSkillTool() {
  if (!cached) {
    cached = createSkillTool({ skillsDirectory: ".skills" })
  }
  return cached
}

/** Concrete type of the `skill` tool returned by {@link getSkillTool}. */
export type SkillTool = Awaited<ReturnType<typeof getSkillTool>>["skill"]
