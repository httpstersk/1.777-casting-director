import { describe, expect, test } from "bun:test"

import { normalizeSeedanceReferences } from "./prompt-references"

describe("normalizeSeedanceReferences", () => {
  test("clamps image tags to the attached range", () => {
    expect(
      normalizeSeedanceReferences("@Image 1 and @Image 9 and @Image0", 3)
    ).toBe("@Image1 and @Image3 and @Image1")
  })

  test("drops audio tags, which the studio binds itself", () => {
    expect(
      normalizeSeedanceReferences("Mara speaks @Audio1 now. @Audio 2", 2)
    ).toBe("Mara speaks now.")
  })
})
