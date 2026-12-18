import { describe, expect, test } from "bun:test"

import { SkillName } from "./constants"
import {
  applyFaceVariantReferenceBindings,
  buildDirectorChatSystemPrompt,
  buildEpicDirectorSystemPrompt,
  buildFaceVariationSystemPrompt,
  buildThreePanelCharacterSheetPrompt,
  buildVideoSheetSystemPrompt,
  buildVoiceDesignSystemPrompt,
  resolveDirectorSkillName,
} from "./prompts"

const base = {
  characterLabels: ["Casey"],
  durationSeconds: 15,
  frames: [{ burstId: "E" as const, caption: "kitchen", timestampSeconds: 1 }],
  skillInstructions: "SKILLS",
}

describe("director skill resolution", () => {
  test("only Muse Video 2 uses the Muse director skill", () => {
    expect(resolveDirectorSkillName("muse-video-2")).toBe(
      SkillName.MuseVideoDirector
    )
    for (const model of ["seedance-2.6", "happy-wan", "kling-4.5", undefined] as const) {
      expect(resolveDirectorSkillName(model)).toBe(SkillName.Shotcaller)
    }
  })

  test("Muse Video 2 director prompt names the eight sections, not the 16 slots", () => {
    const prompt = buildEpicDirectorSystemPrompt({ ...base, videoModel: "muse-video-2" })
    expect(prompt).toContain('skillName: "muse-video-2-director"')
    expect(prompt).toContain("TIMED SHOTS")
    expect(prompt).not.toContain("Slot 1")
    expect(prompt).not.toContain("DO NOT DEVIATE")
    expect(prompt).not.toContain("THE SCRIPT")
  })

  test("other models keep the Shotcaller prompt", () => {
    const prompt = buildEpicDirectorSystemPrompt({ ...base, videoModel: "seedance-2.6" })
    expect(prompt).toBe(buildEpicDirectorSystemPrompt(base))
    expect(prompt).toContain('skillName: "shotcaller-v2"')
    expect(prompt).toContain("DO NOT DEVIATE")
  })

  test("chat prompt follows the selected model", () => {
    const takes = [{ takeNumber: 1, videos: [] }]
    const muse = buildDirectorChatSystemPrompt({ ...base, takes, videoModel: "muse-video-2" })
    expect(muse).toContain('skillName: "muse-video-2-director"')
    expect(muse).toContain("You directed Muse Video 2 drafts")
    const def = buildDirectorChatSystemPrompt({ ...base, takes })
    expect(def).toContain('skillName: "shotcaller-v2"')
    expect(def).toContain("You directed Seedance 2.6 drafts")
  })
})

describe("character prop integration in casting and sheet prompts", () => {
  test("includes attached character props in casting system prompt across vividness tiers with exact image indices", () => {
    const prompt = buildFaceVariationSystemPrompt({
      propLabels: ["Jacket crest logo", "Silver crescent necklace"],
      skillInstructions: "SKILLS",
      vividness: "low",
      wardrobeImageCount: 2,
    })

    expect(prompt).toContain("CHARACTER PROPS (REQUIRED PART OF THE CHARACTER):")
    expect(prompt).toContain('`Image 4` ("Jacket crest logo")')
    expect(prompt).toContain('`Image 5` ("Silver crescent necklace")')
    expect(prompt).toContain("Exception for attached character props")
    expect(prompt).toContain("incorporating every attached character prop")
    expect(prompt).not.toContain("and add no tattoos, piercings, or accessories.")
  })

  test("omits character prop section in casting system prompt when no props are attached", () => {
    const prompt = buildFaceVariationSystemPrompt({
      skillInstructions: "SKILLS",
      vividness: "medium",
    })

    expect(prompt).not.toContain("CHARACTER PROPS")
    expect(prompt).toContain("Add no tattoos, piercings, or accessories.")
  })

  test("binds wardrobe and character prop reference indices cleanly in face variant edit prompts", () => {
    const basePrompt = "Close-up studio portrait."
    expect(applyFaceVariantReferenceBindings(basePrompt, {})).toBe(basePrompt)

    const withPropsOnly = applyFaceVariantReferenceBindings(basePrompt, {
      propLabels: ["Brass pocket watch"],
    })
    expect(withPropsOnly).toContain("reference image 1 for the person's identity")
    expect(withPropsOnly).toContain('reference image 2 ("Brass pocket watch")')
    expect(withPropsOnly).not.toContain("clothing and wardrobe reference")

    const withWardrobeAndProps = applyFaceVariantReferenceBindings(basePrompt, {
      propLabels: ["Chest logo patch", "Silver necklace"],
      wardrobeImageCount: 2,
    })
    expect(withWardrobeAndProps).toContain("reference images 2 through 3")
    expect(withWardrobeAndProps).toContain('reference image 4 ("Chest logo patch")')
    expect(withWardrobeAndProps).toContain('reference image 5 ("Silver necklace")')
  })

  test("integrates attached character props into character sheet prompts and lifts no-props restriction", () => {
    const withoutProps = buildThreePanelCharacterSheetPrompt({
      label: "Character 01",
      transformation: "Short dark hair",
      wardrobe: "Black denim jacket",
    })
    expect(withoutProps).toContain("no props or environment clutter")
    expect(withoutProps).not.toContain("Required character props")

    const withPropsAndLighting = buildThreePanelCharacterSheetPrompt({
      hasSceneLightingRef: true,
      label: "Character 01",
      propLabels: ["Embroidered sun logo", "Gold locket necklace"],
      transformation: "Short dark hair",
      wardrobe: "Black denim jacket",
      wardrobeImageCount: 1,
    })
    expect(withPropsAndLighting).toContain("reference image 2")
    expect(withPropsAndLighting).toContain(
      'Required character props (reference image 3 ("Embroidered sun logo") and reference image 4 ("Gold locket necklace"))'
    )
    expect(withPropsAndLighting).toContain(
      "the final reference image (reference image 5)"
    )
    expect(withPropsAndLighting).toContain("no unrequested props or environment clutter")
    expect(withPropsAndLighting).not.toContain(", no props or environment clutter")
  })
})

describe("multi-reference person likeness in casting and sheet prompts", () => {
  test("shifts wardrobe and prop indices in casting system prompt when multiple subject angles are supplied", () => {
    const prompt = buildFaceVariationSystemPrompt({
      propLabels: ["Silver signet ring"],
      referenceImageCount: 3,
      skillInstructions: "SKILLS",
      vividness: "medium",
      wardrobeImageCount: 2,
    })

    expect(prompt).toContain("`Image 1` through `Image 3`")
    expect(prompt).toContain("all 3 photos show the exact same person")
    expect(prompt).toContain("`Image 4` through `Image 5` are user-uploaded wardrobe reference photos.")
    expect(prompt).toContain('`Image 6` ("Silver signet ring")')
    expect(prompt).toContain("identity comes strictly from `Image 1` through `Image 3`")
  })

  test("binds multi-angle identity references in face variant edits even without wardrobe or props", () => {
    const basePrompt = "Close-up studio portrait."
    const multiOnly = applyFaceVariantReferenceBindings(basePrompt, {
      referenceImageCount: 4,
    })
    expect(multiOnly).toContain("reference images 1 through 4")
    expect(multiOnly).toContain("all 4 photos")
    expect(multiOnly).not.toContain("clothing and wardrobe")

    const multiWithExtras = applyFaceVariantReferenceBindings(basePrompt, {
      propLabels: ["Brass pocket watch"],
      referenceImageCount: 3,
      wardrobeImageCount: 2,
    })
    expect(multiWithExtras).toContain("reference images 1 through 3")
    expect(multiWithExtras).toContain("reference images 4 through 5 strictly as clothing and wardrobe references")
    expect(multiWithExtras).toContain('reference image 6 ("Brass pocket watch")')
  })

  test("synthesizes co-equal multi-angle references in direct character sheet mode and shifts trailing indices", () => {
    const prompt = buildThreePanelCharacterSheetPrompt({
      additionalReferenceImageCount: 2,
      hasSceneLightingRef: true,
      label: "Character 01",
      propLabels: ["Leather satchel"],
      referenceMode: "direct",
      transformation: "Unaltered facial structure",
      wardrobe: "Navy peacoat",
      wardrobeImageCount: 1,
    })

    expect(prompt).toContain("Subject identity locked strictly across reference images 1 through 3")
    expect(prompt).toContain("across all 3 photos")
    expect(prompt).toContain("exact clothing shown in reference image 4")
    expect(prompt).toContain("overriding any clothing worn in reference images 1 through 3")
    expect(prompt).toContain('Required character props (reference image 5 ("Leather satchel"))')
    expect(prompt).toContain("the final reference image (reference image 6)")
  })

  test("anchors primary wardrobe to reference image 1 in direct multi-ref mode when no wardrobe override is supplied", () => {
    const prompt = buildThreePanelCharacterSheetPrompt({
      additionalReferenceImageCount: 2,
      label: "Character 01",
      referenceMode: "direct",
      transformation: "Unaltered facial structure",
      wardrobe: "Garments as photographed",
    })

    expect(prompt).toContain("reference images 1 through 3")
    expect(prompt).toContain("primary reference portrait (reference image 1)")
    expect(prompt).toContain("ignore different outfits worn in reference images 2 through 3")
  })

  test("preserves casting styling while using supplementary angles for 3D bone structure in supplementary mode", () => {
    const prompt = buildThreePanelCharacterSheetPrompt({
      additionalReferenceImageCount: 3,
      hasSceneLightingRef: true,
      label: "Character 02",
      referenceMode: "supplementary",
      transformation: "Bleached buzz cut and scar on brow",
      wardrobe: "Charcoal wool coat",
      wardrobeImageCount: 1,
    })

    expect(prompt).toContain("anchored primarily to reference image 1")
    expect(prompt).toContain("Use reference images 2 through 4 strictly as supplementary multi-angle likeness references")
    expect(prompt).toContain("never revert hairstyle, facial hair, clothing, lighting, background, or intentional casting transformations back to reference images 2 through 4")
    expect(prompt).toContain("exact clothing shown in reference image 5")
    expect(prompt).toContain("the final reference image (reference image 6)")
  })
})

describe("video sheet director system prompt", () => {
  test("mandates simultaneous split-screen layout (left talking close-up, right silent turnaround)", () => {
    const prompt = buildVideoSheetSystemPrompt({
      durationSeconds: 10,
      label: "Character 01",
      signatureNotes: "Dry laugh, spins twin blades smoothly",
      skillInstructions: "SKILLS",
      voiceSampleLine: "You brought two guards for a polite conversation?",
    })

    expect(prompt).toContain('skillName: "video-sheet-director"')
    expect(prompt).toContain("SIMULTANEOUS SPLIT-SCREEN 10-SECOND LAYOUT")
    expect(prompt).toContain("LEFT PANEL (TALKING CLOSE-UP)")
    expect(prompt).toContain("RIGHT PANEL (SILENT TURNAROUND)")
    expect(prompt).toContain("STRICTLY NO SPEAKING ON THE RIGHT")
    expect(prompt).toContain("Dry laugh, spins twin blades smoothly")
    expect(prompt).not.toContain("0-5s")
    expect(prompt).not.toContain("5-10s")
    expect(prompt).not.toContain("Clean hard cut")
    expect(prompt).not.toContain("never a triptych, split-screen")
  })

  test("directs an explicit voice accent override when provided", () => {
    const prompt = buildVideoSheetSystemPrompt({
      durationSeconds: 10,
      label: "Character 01",
      skillInstructions: "SKILLS",
      voiceAccent: "British (RP)",
    })

    expect(prompt).toContain("Voice & accent override")
    expect(prompt).toContain("spoken with a natural British (RP) accent.")
    expect(prompt).not.toContain("static voice traits (timbre, pitch, accent)")
  })
})

describe("voice design and director voice accent prompts", () => {
  test("locks all three voice design auditions to the requested voice accent", () => {
    const withAccent = buildVoiceDesignSystemPrompt({
      label: "Character 01",
      skillInstructions: "SKILLS",
      voiceAccent: "French",
    })
    expect(withAccent).toContain(
      "Requested voice accent (REQUIRED across all 3 options A, B, and C): French"
    )
    expect(withAccent).toContain("ACCENT LOCK")

    const withoutAccent = buildVoiceDesignSystemPrompt({
      label: "Character 01",
      skillInstructions: "SKILLS",
    })
    expect(withoutAccent).not.toContain("ACCENT LOCK")
  })

  test("includes voice accent overrides in Epic Director prompts when provided", () => {
    const prompt = buildEpicDirectorSystemPrompt({
      ...base,
      voicedAccentOverrides: [{ label: "Casey", voiceAccent: "Irish" }],
      voicedLabels: ["Casey"],
    })
    expect(prompt).toContain("VOICE ACCENT OVERRIDES")
    expect(prompt).toContain('"Casey" speaks with a natural Irish accent')
  })
})
