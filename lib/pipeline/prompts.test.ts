import { describe, expect, test } from "bun:test"

import {
  applyFaceVariantLightingGuardrail,
  applyFaceVariantWardrobeBinding,
  buildFaceVariationSystemPrompt,
  buildThreePanelCharacterSheetPrompt,
  buildWardrobeAnalysisSystemPrompt,
} from "./prompts"

describe("face variation wardrobe prompts", () => {
  test("omits WARDROBE LOCK when no wardrobe image or note is supplied", () => {
    const prompt = buildFaceVariationSystemPrompt({
      skillInstructions: "skills",
    })
    expect(prompt).not.toContain("WARDROBE LOCK")
  })

  test("adds WARDROBE LOCK for wardrobe images and notes", () => {
    const prompt = buildFaceVariationSystemPrompt({
      skillInstructions: "skills",
      wardrobeImageCount: 2,
      wardrobeNotes: "olive field jacket",
    })
    expect(prompt).toContain("WARDROBE LOCK")
    expect(prompt).toContain("`Image 2` through `Image 3`")
    expect(prompt).toContain('User wardrobe note: "olive field jacket"')
    expect(prompt).toContain("identity comes strictly from `Image 1`")
  })

  test("applyFaceVariantWardrobeBinding leaves prompt untouched when count is 0", () => {
    expect(applyFaceVariantWardrobeBinding("base prompt", 0)).toBe(
      "base prompt"
    )
  })

  test("applyFaceVariantWardrobeBinding separates identity and wardrobe references", () => {
    const single = applyFaceVariantWardrobeBinding("base prompt", 1)
    expect(single).toContain("first reference image for the person's identity")
    expect(single).toContain("second reference image strictly as a clothing")
    expect(single.endsWith("base prompt")).toBe(true)

    const multi = applyFaceVariantWardrobeBinding("base prompt", 3)
    expect(multi).toContain("remaining 3 reference images strictly as clothing")
  })
})

describe("face variation lighting prompts", () => {
  test("requires a shared gaffer lightLock and avoids film-stock/editorial drift", () => {
    const prompt = buildFaceVariationSystemPrompt({
      skillInstructions: "skills",
    })
    expect(prompt).toContain("`lightLock`")
    expect(prompt).toContain("1.5 to 2 stops under key")
    expect(prompt).toContain("no frontal beauty fill")
    expect(prompt).not.toContain("35mm film look")
    expect(prompt).not.toContain("shared film stock")
  })

  test("applyFaceVariantLightingGuardrail appends once with clean punctuation", () => {
    const withoutPeriod = applyFaceVariantLightingGuardrail("Studio portrait")
    expect(withoutPeriod).toContain("Studio portrait. Natural, restrained skin exposure")
    expect(withoutPeriod).toContain("no flat frontal beauty fill")
    expect(withoutPeriod).toContain("no unmotivated rim light.")

    const withPeriod = applyFaceVariantLightingGuardrail("Studio portrait.  ")
    expect(withPeriod).toContain("Studio portrait. Natural, restrained skin exposure")
    expect(withPeriod).not.toContain("..")

    expect(applyFaceVariantLightingGuardrail(withoutPeriod)).toBe(withoutPeriod)
  })
})

describe("character sheet wardrobe prompts", () => {
  test("preserves portrait-based wardrobe extension when no wardrobe images are attached", () => {
    const prompt = buildThreePanelCharacterSheetPrompt({
      label: "Character 01",
      transformation: "short curls",
      wardrobe: "navy wool coat",
    })
    expect(prompt).toContain(
      "Full-body wardrobe extended naturally and consistently from the portrait collar"
    )
    expect(prompt).not.toContain("overriding any clothing worn")
  })

  test("binds wardrobe reference image(s) separately from the identity portrait", () => {
    const prompt = buildThreePanelCharacterSheetPrompt({
      label: "Character 01",
      transformation: "short curls",
      wardrobe: "olive field jacket",
      wardrobeImageCount: 1,
    })
    expect(prompt).toContain("first input reference portrait")
    expect(prompt).toContain("the second reference image")
    expect(prompt).toContain(
      "overriding any clothing worn in the first portrait image"
    )
    expect(prompt).toContain("collar/upper garment matching the wardrobe reference")
  })
})

describe("wardrobe analysis system prompt", () => {
  test("targets a single wardrobe photo or combines multiple pieces", () => {
    const single = buildWardrobeAnalysisSystemPrompt(1)
    expect(single).toContain("uploaded wardrobe photo")
    expect(single).toContain("Ignore any person")

    const multi = buildWardrobeAnalysisSystemPrompt(3)
    expect(multi).toContain("3 uploaded wardrobe photos combined")
  })
})
