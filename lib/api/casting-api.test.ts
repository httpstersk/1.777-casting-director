import { describe, expect, test } from "bun:test"

import { characterSheetQueryOptions } from "./casting-api"

const variant = {
  imageUrl: "/generated/thread/portrait-a.jpg",
  label: "Character 01",
  prompt: "Cinematic portrait",
  status: "ready" as const,
  transformation: "A quiet detective",
  variantNumber: 1,
  wardrobe: "Dark wool coat",
}

describe("characterSheetQueryOptions", () => {
  test("gives replaced source media a distinct query identity", () => {
    const initial = characterSheetQueryOptions("thread-1", variant)
    const replacement = characterSheetQueryOptions("thread-1", {
      ...variant,
      imageUrl: "/generated/thread/portrait-b.jpg",
    })

    expect(initial.queryKey).not.toEqual(replacement.queryKey)
  })

  test("keeps an identical generation input deduplicated", () => {
    expect(characterSheetQueryOptions("thread-1", variant).queryKey).toEqual(
      characterSheetQueryOptions("thread-1", variant).queryKey
    )
  })

  test("distinguishes an explicitly restarted identical input", () => {
    const initial = characterSheetQueryOptions("thread-1", variant)
    const restarted = characterSheetQueryOptions(
      "thread-1",
      variant,
      undefined,
      undefined,
      undefined,
      undefined,
      1
    )

    expect(initial.queryKey).not.toEqual(restarted.queryKey)
  })
})
