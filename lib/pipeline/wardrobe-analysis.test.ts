import { describe, expect, test } from "bun:test"

import { replaceFirstMediaMatch } from "@/lib/runs/media-upload"

import { WARDROBE_NOTES_MAX_LENGTH } from "./constants"
import { sanitizeWardrobeDescription } from "./wardrobe-analysis"

describe("sanitizeWardrobeDescription", () => {
  test("strips prefixes, wrapping quotes, and extra whitespace", () => {
    expect(
      sanitizeWardrobeDescription(
        '  Wardrobe: "Charcoal wool overcoat,\n  cream ribbed turtleneck, dark denim."  '
      )
    ).toBe("Charcoal wool overcoat, cream ribbed turtleneck, dark denim.")
  })

  test("clamps long descriptions to WARDROBE_NOTES_MAX_LENGTH at a word boundary", () => {
    const longText = Array.from({ length: 60 }, (_, i) => `garment${i}`).join(
      " "
    )
    const sanitized = sanitizeWardrobeDescription(longText)
    expect(sanitized.length).toBeLessThanOrEqual(WARDROBE_NOTES_MAX_LENGTH)
    expect(sanitized.endsWith(" ")).toBe(false)
    expect(longText.startsWith(sanitized)).toBe(true)
  })
})

describe("replaceFirstMediaMatch", () => {
  test("replaces only the first matching data URI", () => {
    expect(
      replaceFirstMediaMatch(["data:a", "data:b", "data:a"], "data:a", "/a.jpg")
    ).toEqual(["/a.jpg", "data:b", "data:a"])
  })

  test("returns a copy unchanged when target was already removed", () => {
    const original = ["/b.jpg"]
    expect(replaceFirstMediaMatch(original, "data:missing", "/a.jpg")).toEqual([
      "/b.jpg",
    ])
  })
})
