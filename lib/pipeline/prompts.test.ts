import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, test } from "bun:test"

import {
  SkillName,
  resolveDirectorTechnique,
} from "./constants"
import {
  applyBurstLookFirstGuardrail,
  applyFaceVariantReferenceBindings,
  applySceneDigestEditingRuleGuardrail,
  buildBurstShootingSystemPrompt,
  buildDirectorChatSystemPrompt,
  buildEpicDirectorSystemPrompt,
  buildFaceVariationSystemPrompt,
  buildPrevizLayoutSystemPrompt,
  buildSceneCameraAnalystSystemPrompt,
  buildSceneDigestEditingRule,
  buildSceneMoodBoardAnalystSystemPrompt,
  buildThreePanelCharacterSheetPrompt,
  buildVideoSheetSystemPrompt,
  buildVoiceDesignSystemPrompt,
  resolveDirectorSkillName,
} from "./prompts"
import {
  directorChatRequestSchema,
  directorVideosRequestSchema,
  submitCameraReportInputSchema,
  submitMoodBoardReportInputSchema,
} from "./schemas"

const base = {
  characterLabels: ["Casey"],
  durationSeconds: 15,
  frames: [{ burstId: "E" as const, caption: "kitchen", timestampSeconds: 1 }],
  skillInstructions: "SKILLS",
}

describe("director skill resolution", () => {
  test("only Muse Video 2 uses the Muse scene director skill", () => {
    expect(resolveDirectorSkillName("muse-video-2")).toBe(
      SkillName.SceneDirectorMuse
    )
    for (const model of ["seedance-2.6", "happy-wan", "kling-4.5", undefined] as const) {
      expect(resolveDirectorSkillName(model)).toBe(SkillName.SceneDirectorSeedance)
    }
  })

  test("Muse Video 2 director prompt names the eight sections, not the 16 slots", () => {
    const prompt = buildEpicDirectorSystemPrompt({ ...base, videoModel: "muse-video-2" })
    expect(prompt).toContain("scene-director-muse")
    expect(prompt).toContain("TIMED SHOTS")
    expect(prompt).not.toContain("Slot 1")
    expect(prompt).not.toContain("DO NOT DEVIATE")
    expect(prompt).not.toContain("THE SCRIPT")
  })

  test("other models keep the Seedance scene director prompt", () => {
    const prompt = buildEpicDirectorSystemPrompt({ ...base, videoModel: "seedance-2.6" })
    expect(prompt).toBe(buildEpicDirectorSystemPrompt(base))
    expect(prompt).toContain("scene-director-seedance")
    expect(prompt).toContain("DO NOT DEVIATE")
  })

  test("chat prompt follows the selected model", () => {
    const takes = [{ takeNumber: 1, videos: [] }]
    const muse = buildDirectorChatSystemPrompt({ ...base, takes, videoModel: "muse-video-2" })
    expect(muse).toContain('skillName: "scene-director-muse"')
    expect(muse).toContain("You directed Muse Video 2 drafts")
    const def = buildDirectorChatSystemPrompt({ ...base, takes })
    expect(def).toContain('skillName: "scene-director-seedance"')
    expect(def).toContain("You directed Seedance 2.6 drafts")
  })

  test("explicit directorTechnique override decouples technique from videoModel", () => {
    expect(
      resolveDirectorSkillName("seedance-2.6", SkillName.SceneDirectorMuse)
    ).toBe(SkillName.SceneDirectorMuse)
    expect(
      resolveDirectorSkillName("muse-video-2", SkillName.SceneDirectorSeedance)
    ).toBe(SkillName.SceneDirectorSeedance)
    expect(resolveDirectorTechnique("seedance-2.6", "auto")).toBe(
      SkillName.SceneDirectorSeedance
    )
    expect(resolveDirectorTechnique("muse-video-2", "auto")).toBe(
      SkillName.SceneDirectorMuse
    )
    expect(
      resolveDirectorTechnique("seedance-2.6", SkillName.SceneDirectorMuse)
    ).toBe(SkillName.SceneDirectorMuse)

    const museOnSeedance = buildEpicDirectorSystemPrompt({
      ...base,
      directorTechnique: SkillName.SceneDirectorMuse,
      videoModel: "seedance-2.6",
    })
    expect(museOnSeedance).toContain("scene-director-muse")
    expect(museOnSeedance).toContain("TIMED SHOTS")
    expect(museOnSeedance).not.toContain("DO NOT DEVIATE")

    const seedanceOnMuse = buildEpicDirectorSystemPrompt({
      ...base,
      directorTechnique: SkillName.SceneDirectorSeedance,
      videoModel: "muse-video-2",
    })
    expect(seedanceOnMuse).toContain("scene-director-seedance")
    expect(seedanceOnMuse).toContain("DO NOT DEVIATE")

    const takes = [{ takeNumber: 1, videos: [] }]
    const chatOverride = buildDirectorChatSystemPrompt({
      ...base,
      directorTechnique: SkillName.SceneDirectorMuse,
      takes,
      videoModel: "seedance-2.6",
    })
    expect(chatOverride).toContain('skillName: "scene-director-muse"')
    expect(chatOverride).toContain("You directed Seedance 2.6 drafts")
  })

  test("director request schemas accept valid directorTechnique overrides and reject invalid values", () => {
    const common = {
      characterSheets: [
        {
          label: "Character 01",
          sheetImageUrl: "/generated/t1/03-sheets/c1.jpg",
          variantNumber: 1,
        },
      ],
      durationSeconds: 15,
      frames: [
        {
          burstId: "E" as const,
          caption: "wide kitchen",
          imageUrl: "/generated/t1/05-selects/f1.jpg",
          timestampSeconds: 1.5,
        },
      ],
    }

    expect(
      directorVideosRequestSchema.safeParse({
        ...common,
        directorTechnique: SkillName.SceneDirectorMuse,
      }).success
    ).toBe(true)
    expect(
      directorVideosRequestSchema.safeParse({
        ...common,
        directorTechnique: "invalid-skill",
      }).success
    ).toBe(false)

    expect(
      directorChatRequestSchema.safeParse({
        ...common,
        directorTechnique: SkillName.SceneDirectorSeedance,
        messages: [{ role: "user", text: "Tighter lens on shot 2." }],
        takes: [
          {
            takeNumber: 1,
            videos: [
              {
                prompt: "p",
                stageArchitecture: "a",
                status: "ready",
                styleLabel: "V1",
                variationNumber: 1,
              },
            ],
          },
        ],
      }).success
    ).toBe(true)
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

    expect(prompt).toContain("video-sheet-director")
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

describe("cinema-realism prompt directives", () => {
  test("Seedance and Muse scene director prompts enforce all five cinema-realism pillars", () => {
    for (const videoModel of ["seedance-2.6", "muse-video-2"] as const) {
      const prompt = buildEpicDirectorSystemPrompt({ ...base, videoModel })
      expect(prompt).toContain("soft highlight roll-off")
      expect(prompt).toContain("natural highlight diffusion")
      expect(prompt).toContain("fine organic film grain")
      expect(prompt).toContain("slight optical aberrations")
      expect(prompt).toContain("slight lens breathing")
      expect(prompt).toContain("restrained digital sharpness")
      expect(prompt).toContain("localized natural overexposure")
      expect(prompt).toContain("natural subsurface scattering")
      expect(prompt).toContain("garment weight")
      expect(prompt).toContain("hair inertia")
      expect(prompt).toContain("Independent Color System")
      expect(prompt).toContain("STRICT ASSET ROLE SEPARATION")
      expect(prompt).toContain("24mm")
      expect(prompt).toContain("100mm+")
    }
  })

  test("Director chat prompt preserves cinema-realism rules and Independent Color System", () => {
    const prompt = buildDirectorChatSystemPrompt({
      ...base,
      takes: [{ takeNumber: 1, videos: [] }],
    })
    expect(prompt).toContain("slight optical aberrations")
    expect(prompt).toContain("localized natural overexposure")
    expect(prompt).toContain("Independent Color System")
    expect(prompt).toContain("strict asset role separation")
  })

  test("Burst Shooting Director asks for photographic looks and off-center composition without shouted framing", () => {
    const skill = readFileSync(
      join(process.cwd(), ".skills/burst-shooting-director/SKILL.md"),
      "utf8"
    )
    for (const text of [
      skill,
      buildBurstShootingSystemPrompt({
        characterLabels: ["Character 01"],
        skillInstructions: "SKILLS",
      }),
      buildBurstShootingSystemPrompt({
        burstIds: ["G"],
        characterLabels: ["Character 01"],
        skillInstructions: "SKILLS",
      }),
    ]) {
      expect(text).not.toMatch(/DO NOT DEVIATE:/)
      expect(text).not.toContain("allowed at most once per burst")
    }
    const prompt = buildBurstShootingSystemPrompt({
      characterLabels: ["Character 01"],
      skillInstructions: "SKILLS",
    })
    expect(prompt).toContain("zero motion blur")
    expect(prompt).toContain("off-center")
    expect(prompt).toContain("leading lines")
    expect(prompt).toContain("4-part Independent Color System")
    expect(prompt).toContain("FOCAL LENGTH & SPATIAL RELATIONSHIPS")
    expect(skill).toContain("change camera or format between adjacent shots")
  })

  test("Burst G varies lens, framing and exposure per cut within one palette", () => {
    const prompt = buildBurstShootingSystemPrompt({
      burstIds: ["G"],
      characterLabels: ["Character 01"],
      skillInstructions: "SKILLS",
    })
    expect(prompt).toContain("Change lens, framing and exposure between adjacent cuts")
    expect(prompt).toContain("keep white balance, palette and film response consistent")
    expect(prompt).toContain("never repeat a complete setup")
    expect(prompt).toContain("sensitivity")
  })

  test("Burst G Scene Digest prompt builder and guardrail inject the exact 30s / 60-cut EDITING RULE", () => {
    const exactRule = buildSceneDigestEditingRule(30)
    expect(exactRule).toBe(
      "EDITING RULE: Create a rapid-fire 30-second visual scene digest covering every location, threshold, vehicle, prop, and key story beat of the scene below with a CRISP HARD CUT EVERY 0.5 SECONDS (roughly 60 distinct full-frame shots in 30 seconds). Every cut may use its own lens, aperture, and exposure while holding the palette and tonal response of the opening look, and every cut places its subject off-center in a deliberate composition (rule of thirds, leading lines, foreground layers, negative space). Never linger on any shot longer than a second; cut to fresh angles, distances, and story beats (wide architectural masters, exterior-to-interior thresholds, medium two-shots, close-ups, OTS reverses, and recurring prop inserts) with readable framing and restrained motion blur. Clean full-frame hard cuts ONLY — NO dissolves, NO crossfades, NO split screens, NO text overlays, NO title cards, NO captions."
    )

    const digestOnly = buildBurstShootingSystemPrompt({
      burstIds: ["G"],
      characterLabels: ["Character 01"],
      sceneBrief: "Arrival in a black sedan, crossing the lobby threshold, rooftop confrontation.",
      skillInstructions: "SKILLS",
    })
    expect(digestOnly).toContain(exactRule)
    expect(digestOnly).toContain("DO NOT compress it into a single frozen instant")
    expect(digestOnly).toContain("0–5s")
    expect(digestOnly).toContain("25–30s")

    const mixed = buildBurstShootingSystemPrompt({
      burstIds: ["E", "G"],
      characterLabels: ["Character 01"],
      sceneBrief: "Full storyline across alley, garage, and diner.",
      skillInstructions: "SKILLS",
    })
    expect(mixed).toContain(exactRule)
    expect(mixed).toContain("`E` (5s)")
    expect(mixed).toContain("`G` (30s)")

    const guarded = applySceneDigestEditingRuleGuardrail(
      "35mm cinema optics.",
      30
    )
    expect(guarded.startsWith(exactRule)).toBe(true)
    expect(applySceneDigestEditingRuleGuardrail(guarded, 30)).toBe(guarded)
  })

  test("Burst prompts lead with the still's look before camera or editing rules", () => {
    const exactRule = buildSceneDigestEditingRule(30)
    const look = "LOOK: Simulated footage shot on an ARRI Alexa Mini LF with Cooke Panchro/i Classic 50mm."

    // Editing rule first -> look moves ahead of it.
    const reordered = applySceneDigestEditingRuleGuardrail(
      `${exactRule}\n\n${look}\nAsset map.`,
      30
    )
    expect(reordered.startsWith(look)).toBe(true)
    expect(reordered.indexOf(exactRule)).toBeGreaterThan(0)
    expect(reordered.split(exactRule).length).toBe(2)
    expect(applySceneDigestEditingRuleGuardrail(reordered, 30)).toBe(reordered)

    // Rule missing -> inserted right after the look.
    const inserted = applySceneDigestEditingRuleGuardrail(`${look}\nAsset map.`, 30)
    expect(inserted.startsWith(`${look}\n\n${exactRule}`)).toBe(true)

    // A-F: misplaced look is moved to the front; idempotent; no-look unchanged.
    const camera = "Motor-drive burst of one frozen instant."
    const fixed = applyBurstLookFirstGuardrail(`${camera}\n${look}\n0–1s: cut.`)
    expect(fixed.startsWith(look)).toBe(true)
    expect(applyBurstLookFirstGuardrail(fixed)).toBe(fixed)
    expect(applyBurstLookFirstGuardrail(camera)).toBe(camera)

    const system = buildBurstShootingSystemPrompt({
      burstIds: ["A", "G"],
      characterLabels: ["Character 01"],
      skillInstructions: "SKILLS",
    })
    expect(system).toContain("FIRST paragraph")
    expect(system).toContain("Simulated footage shot on")
    expect(system).not.toContain("not a single grade")
  })

  test("Scene Camera Analyst prompt and schema require 4-part colorPalette and optical effects", () => {
    const prompt = buildSceneCameraAnalystSystemPrompt({
      skillInstructions: "SKILLS",
    })
    expect(prompt).toContain("colorPalette")
    expect(prompt).toContain("Independent Color System")

    const parsed = submitCameraReportInputSchema.safeParse({
      aperture: "T2.8",
      cameraBody: "ARRI Alexa Mini LF",
      captureFormat: "Full-frame digital cinema",
      colorPalette:
        "Primary: desaturated sage-grey walls; Secondary: walnut wood and olive wool; Shadows: lifted cool blue-charcoal; Highlights: 2900K amber practical bloom and ivory window roll-off.",
      confidence: "high",
      filmStockOrSensor: "Large-format cinema sensor, Kodak Vision3 print curve",
      focalLength: "50mm",
      grainAndPrint:
        "Fine organic film grain, subtle 1/8 Black Pro-Mist highlight diffusion, slight optical aberrations.",
      iso: "ISO 800",
      lenses: "Cooke Panchro/i Classic 50mm spherical prime with Black Pro-Mist 1/8",
      lightingConditions: "Practical 3200K tungsten lamps with soft overcast window fill",
      lookLine:
        "Shot on an ARRI Alexa Mini LF for natural skin tones and soft highlight roll-off with a Cooke Panchro/i Classic 50mm prime at T2.8 and Black Pro-Mist 1/8 softening highlights and edges, 24fps at 1/48s (180 degree shutter), ISO 800, practical tungsten lamps at 3200K with cool overcast window fill, localized natural overexposure along window glass, fine organic film grain. Palette: primary desaturated sage-grey walls, secondary walnut wood and olive wool, shadows lifted cool blue-charcoal, highlights 2900K amber practical bloom and ivory window roll-off.",
      shutter: "1/48s at 180 degree shutter angle (24fps)",
      tonalCharacter:
        "Moderate contrast, soft highlight roll-off, localized natural overexposure, restrained sharpness.",
    })
    expect(parsed.success).toBe(true)
  })

  test("Video Sheet Director enforces optical realism, skin subsurface scattering, and turnaround biomechanics", () => {
    const prompt = buildVideoSheetSystemPrompt({
      durationSeconds: 10,
      label: "Character 01",
      skillInstructions: "SKILLS",
    })
    expect(prompt).toContain("slight optical aberrations")
    expect(prompt).toContain("restrained digital sharpness")
    expect(prompt).toContain("natural subsurface scattering")
    expect(prompt).toContain("center-of-gravity weight shift")
    expect(prompt).toContain("clothes carrying fabric weight")
    expect(prompt).toContain("hair lagging turns with physical inertia")
  })

  test("Burst Shooting Director switches to Mood Board Style-Blend mode with shifted character indices when sceneImageCount > 1", () => {
    const prompt = buildBurstShootingSystemPrompt({
      burstIds: ["E"],
      characterLabels: ["Character 01", "Character 02"],
      hasPreviz: true,
      propLabels: ["Brass Compass"],
      sceneImageCount: 3,
      sceneStyleBlend:
        "Rain-slicked brutalist concrete architecture fused with soft 16mm amber sodium backlight and cool indigo shadow fill.",
      skillInstructions: "SKILLS",
    })

    expect(prompt).toContain("Mood Board Style Reference 1 of 3")
    expect(prompt).toContain("Mood Board Style Reference 3 of 3")
    expect(prompt).toContain("MOOD BOARD STYLE BLEND (3 REFERENCES: @Image 1..@Image 3)")
    expect(prompt).toContain("Rain-slicked brutalist concrete architecture")
    // Character sheets start at @Image 4 and @Image 5, Prop at @Image 6, Previz at @Image 7
    expect(prompt).toContain('`@Image 4` -> Three-Panel Body Composite Character Sheet for "Character 01"')
    expect(prompt).toContain('`@Image 5` -> Three-Panel Body Composite Character Sheet for "Character 02"')
    expect(prompt).toContain('`@Image 6` -> Prop Sheet for "Brass Compass"')
    expect(prompt).toContain("`@Image 7` -> Previz Blocking Frame")
    expect(prompt).toContain("MOOD BOARD STYLE BLEND & CHARACTER INSERTION")
    expect(prompt).not.toContain("CHARACTER SWAP: Inspect `@Image 1`")
  })

  test("Scene Mood Board Analyst prompt, Previz mood board prompt, Character Sheet lighting note, and mood board schema work together", () => {
    const moodPrompt = buildSceneMoodBoardAnalystSystemPrompt({
      imageCount: 4,
      skillInstructions: "SKILLS",
    })
    expect(moodPrompt).toContain("Image 1` through `Image 4")
    expect(moodPrompt).toContain("submitMoodBoardReport")
    expect(moodPrompt).toContain("styleBlend")

    const previzPrompt = buildPrevizLayoutSystemPrompt({
      sceneImageCount: 3,
      skillInstructions: "SKILLS",
    })
    expect(previzPrompt).toContain("Image 1` through `Image 3")
    expect(previzPrompt).toContain("mood board style references")

    const sheetPrompt = buildThreePanelCharacterSheetPrompt({
      hasSceneLightingRef: true,
      label: "Character 01",
      sceneLightingStyleNote:
        "Warm 2700K sodium rim light against cool teal dusk ambient fill",
      transformation: "Short dark hair",
      wardrobe: "Charcoal wool coat",
    })
    expect(sheetPrompt).toContain(
      "Warm 2700K sodium rim light against cool teal dusk ambient fill"
    )

    const validMoodBoardReport = submitMoodBoardReportInputSchema.safeParse({
      aperture: "T2.0",
      cameraBody: "ARRI Alexa 35",
      captureFormat: "Super 35 digital cinema",
      colorPalette:
        "Primary: wet slate concrete; Secondary: weathered brass and olive wool; Shadows: deep blue-black; Highlights: warm 2600K amber bloom.",
      confidence: "high",
      filmStockOrSensor: "Super 35 digital sensor graded to Kodak 500T curve",
      focalLength: "40mm",
      grainAndPrint:
        "Medium organic 35mm grain with subtle 1/4 Black Pro-Mist highlight bloom.",
      imageContributions: [
        {
          contribution: "Brutalist stepped concrete corridors and wet stone sheen",
          imageIndex: 1,
          role: "Architecture",
        },
        {
          contribution: "Warm amber practical halation against indigo shadow fill",
          imageIndex: 2,
          role: "Lighting",
        },
      ],
      iso: "ISO 1600",
      lenses: "Cooke Panchro/i Classic 40mm prime with Black Pro-Mist 1/4",
      lightingConditions:
        "Motivated 2600K sodium practicals with cool overcast 6500K sky bounce",
      lookLine:
        "Shot on an ARRI Alexa 35 with a Cooke Panchro/i Classic 40mm prime at T2.0 and Black Pro-Mist 1/4 softening highlight edges, 24fps at 1/48s (180 degree shutter), ISO 1600, motivated 2600K sodium practicals with cool overcast 6500K sky bounce, medium organic grain and soft highlight roll-off. Palette: primary wet slate concrete, secondary weathered brass and olive wool, shadows deep blue-black, highlights warm 2600K amber bloom.",
      shutter: "1/48s at 180 degree shutter angle (24fps)",
      styleBlend:
        "Wet brutalist concrete corridors softened by low coastal mist and warm 2600K amber sodium practicals casting long reflections over dark slate floors, balanced by cool 6500K indigo sky fill three stops under, unified by subtle 1/4 diffusion halation and organic 35mm grain so inserted characters' skin and garments absorb warm key spill and cool shadow wrap seamlessly. Palette: primary wet slate concrete, secondary weathered brass and olive wool, shadows deep blue-black, highlights warm 2600K amber bloom.",
      tonalCharacter:
        "Rich mid-contrast with lifted cool shadows and soft amber highlight roll-off.",
    })
    expect(validMoodBoardReport.success).toBe(true)

    // Requires at least 2 imageContributions for a mood board report.
    const singleContribution = submitMoodBoardReportInputSchema.safeParse({
      ...(validMoodBoardReport.success ? validMoodBoardReport.data : {}),
      imageContributions: [
        {
          contribution: "Only one image",
          imageIndex: 1,
          role: "Lighting",
        },
      ],
    })
    expect(singleContribution.success).toBe(false)
  })
})
