import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts") ? [path] : []
  })
}

/** World statuses are written only by the machine; everything else reads them or asks the machine to move. */
const WORLD_WRITERS = [
  "lib/world/",
  "hooks/use-world.ts",
  "lib/pipeline/",
  "lib/storage/",
]

describe("state machine guardrails", () => {
  test("no file outside the World machine assigns a World stage status", () => {
    const offenders: string[] = []
    const pattern = /status:\s*"(captioning|posing|viewing|review|building|meshing)"/
    for (const dir of ["app", "components", "hooks", "lib"]) {
      for (const file of sourceFiles(join(ROOT, dir))) {
        const rel = relative(ROOT, file)
        if (WORLD_WRITERS.some((allowed) => rel.startsWith(allowed))) continue
        if (pattern.test(readFileSync(file, "utf8"))) offenders.push(rel)
      }
    }
    expect(offenders).toEqual([])
  })
})
