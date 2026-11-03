import { createBashTool } from "bash-tool"
import { Bash } from "just-bash"

const SKILL_SANDBOX_DESTINATION = "/workspace"

/** Options for creating a skill-aware bash toolkit. */
export interface SkillBashOptions {
  /** Additional instructions appended to the bash tool description. */
  extraInstructions?: string
  /** Virtual files mounted into the in-memory workspace (e.g. `.skills/`). */
  files: Record<string, string>
}

/**
 * Creates a bash toolkit backed by a `just-bash` sandbox with `defenseInDepth`
 * disabled.
 *
 * `just-bash` enables `defenseInDepth` by default, which wraps
 * `globalThis.performance` in a security proxy during command execution.
 * In a Next.js server process, Next's own `AsyncHooks` timer instrumentation
 * concurrently accesses `performance.measure()` and throws a
 * `SecurityViolationError` when it hits the proxy. Disabling `defenseInDepth`
 * avoids that conflict while keeping all commands strictly inside the
 * in-memory virtual filesystem (`just-bash` has no real disk or network
 * access regardless of this flag).
 *
 * @param options - Virtual skill files and optional extra instructions.
 * @returns A `createBashTool` result with `bash`, `readFile`, and `writeFile` tools.
 */
export function createSkillBashToolkit(options: SkillBashOptions) {
  const sandbox = new Bash({
    cwd: SKILL_SANDBOX_DESTINATION,
    defenseInDepth: false,
  })

  return createBashTool({
    destination: SKILL_SANDBOX_DESTINATION,
    extraInstructions: options.extraInstructions,
    files: options.files,
    sandbox,
  })
}

/** Concrete `tools` map returned by {@link createSkillBashToolkit}. */
export type SkillBashTools = Awaited<
  ReturnType<typeof createSkillBashToolkit>
>["tools"]
