import { describe, expect, test } from "bun:test"

import {
  BURST_PROMPT_MAX_LENGTH,
  SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH,
  SCENE_DIGEST_SHOT_COUNT,
} from "./constants"
import { buildSceneDigestPlannerSystemPrompt } from "./prompts"
import {
  buildSceneDigestBurstSpec,
  buildSceneDigestEditingRule,
  buildSceneDigestPrompt,
  buildTimeOfDayLightingLock,
  DEFAULT_SCENE_DIGEST_VISUAL_STYLE,
  detectSceneTimeOfDay,
  formatSceneDigestTimedShots,
  selectSceneDigestReferences,
} from "./scene-digest"
import { submitSceneDigestShotsInputSchema } from "./schemas"

describe("detectSceneTimeOfDay", () => {
  test("detects unified NIGHT across multiple sluglines including CONTINUOUS inheritance", () => {
    const script = [
      "1. EXT. RAIN-SLICKED ALLEY - NIGHT",
      "A black sedan idles beneath a sodium lamp.",
      "",
      "2. INT./EXT. SEDAN - CONTINUOUS",
      "MARA checks the rearview mirror.",
      "",
      "3. INT. LOBBY - LATE NIGHT",
      "Fluorescent tubes buzz above wet terrazzo.",
    ].join("\n")

    expect(detectSceneTimeOfDay(script)).toBe("night")
  })

  test("detects unified DAY and TWILIGHT sluglines", () => {
    const dayScript = [
      "EXT. COASTAL HIGHWAY - MORNING",
      "Sun bounces off the guardrail.",
      "INT. DINER - DAY - LATER",
      "Coffee steam curls into window light.",
    ].join("\n")
    expect(detectSceneTimeOfDay(dayScript)).toBe("day")

    const twilightScript = [
      "EXT. ROOFTOP - DUSK",
      "Amber skyline bleeds into cobalt clouds.",
      "INT. STAIRWELL - SUNSET",
      "Long low shadows streak across concrete.",
    ].join("\n")
    expect(detectSceneTimeOfDay(twilightScript)).toBe("twilight")
  })

  test("returns null when sluglines mix time-of-day buckets or when no sluglines exist", () => {
    const mixed = [
      "EXT. PARKING LOT - DAY",
      "She locks the trunk.",
      "INT. APARTMENT - NIGHT",
      "The phone vibrates on the table.",
    ].join("\n")
    expect(detectSceneTimeOfDay(mixed)).toBeNull()

    expect(
      detectSceneTimeOfDay(
        "Into the night they walked, extra shadows trailing behind them."
      )
    ).toBeNull()
    expect(detectSceneTimeOfDay("")).toBeNull()
  })
})

describe("selectSceneDigestReferences", () => {
  test("orders characters first, then scene/moodboard refs, then props, and points startImageIndex at the primary scene still", () => {
    const selected = selectSceneDigestReferences({
      characterSheets: [
        { dataUri: "data:image/png;base64,char1", label: "Character 01" },
        { dataUri: "data:image/png;base64,char2", label: "Mara" },
      ],
      propSheets: [
        { dataUri: "data:image/png;base64,prop1", label: "Brass Compass" },
      ],
      sceneImages: [
        { dataUri: "data:image/png;base64,scene1" },
      ],
    })

    expect(selected.orderedReferenceImages).toEqual([
      "data:image/png;base64,char1",
      "data:image/png;base64,char2",
      "data:image/png;base64,scene1",
      "data:image/png;base64,prop1",
    ])
    expect(selected.characterImageIndices).toEqual([1, 2])
    expect(selected.startImageIndex).toBe(3)
    expect(selected.bindings[0]?.bindingText).toContain(
      "@Image1 shows character Character 01 (preserve exact face, hair, age, and wardrobe"
    )
    expect(selected.bindings[1]?.bindingText).toContain(
      "@Image2 shows character Mara"
    )
    expect(selected.bindings[2]?.bindingText).toContain(
      "@Image3 shows location and moodboard reference"
    )
    expect(selected.bindings[3]?.bindingText).toContain(
      "@Image4 shows prop Brass Compass"
    )
  })

  test("supports running with no scene still (characters + props only)", () => {
    const selected = selectSceneDigestReferences({
      characterSheets: [
        { dataUri: "data:image/png;base64,char1", label: "Character 01" },
      ],
      propSheets: [
        { dataUri: "data:image/png;base64,prop1", label: "Silver Key" },
      ],
      sceneImages: [],
    })

    expect(selected.orderedReferenceImages).toEqual([
      "data:image/png;base64,char1",
      "data:image/png;base64,prop1",
    ])
    expect(selected.characterImageIndices).toEqual([1])
    expect(selected.startImageIndex).toBe(1)
  })

  test("caps at 8 references while reserving a slot for the primary scene still", () => {
    const chars = Array.from({ length: 8 }, (_, idx) => ({
      dataUri: `data:image/png;base64,c${idx + 1}`,
      label: `Character 0${idx + 1}`,
    }))
    const scenes = [
      { dataUri: "data:image/png;base64,s1", role: "Lighting" },
      { dataUri: "data:image/png;base64,s2", role: "Architecture" },
    ]
    const props = [{ dataUri: "data:image/png;base64,p1", label: "Watch" }]

    const selected = selectSceneDigestReferences({
      characterSheets: chars,
      propSheets: props,
      sceneImages: scenes,
    })

    expect(selected.orderedReferenceImages).toHaveLength(8)
    expect(selected.characterImageIndices).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(selected.startImageIndex).toBe(8)
    expect(selected.orderedReferenceImages[7]).toBe("data:image/png;base64,s1")
  })
})

describe("buildSceneDigestPrompt", () => {
  test("assembles all six sections in strict order with verbatim screenplay at the end", () => {
    const screenplay = [
      "EXT. MOTEL COURTYARD - NIGHT",
      "Neon flickers over wet asphalt as ELENA steps out of the coupe.",
      "",
      "INT. MOTEL ROOM 12 - CONTINUOUS",
      "She sets the brass key on the nightstand.",
    ].join("\n")

    const refs = selectSceneDigestReferences({
      characterSheets: [
        { dataUri: "data:image/png;base64,c1", label: "Elena" },
      ],
      sceneImages: [{ dataUri: "data:image/png;base64,s1" }],
    })

    const prompt = buildSceneDigestPrompt({
      cameraLookLine: "Shot on ARRI Alexa Mini LF with Cooke Panchro 40mm.",
      directorNotes: "Push wet neon reflections and tight doorway sightlines.",
      durationSeconds: 30,
      referenceBindings: refs.bindings,
      sceneText: screenplay,
      visualStyle: "Neo-noir 35mm night photography with wet slate and amber neon.",
    })

    const styleIdx = prompt.indexOf("VISUAL STYLE & FINISH:")
    const timeIdx = prompt.indexOf("TIME OF DAY & LIGHTING LOCK:")
    const editIdx = prompt.indexOf("EDITING RULE:")
    const castIdx = prompt.indexOf("CAST & DESIGN LOCK:")
    const notesIdx = prompt.indexOf("DIRECTOR NOTES:")
    const sceneIdx = prompt.indexOf("FULL SCENE TO SUMMARIZE VISUALLY:")

    expect(styleIdx).toBe(0)
    expect(timeIdx).toBeGreaterThan(styleIdx)
    expect(editIdx).toBeGreaterThan(timeIdx)
    expect(castIdx).toBeGreaterThan(editIdx)
    expect(notesIdx).toBeGreaterThan(castIdx)
    expect(sceneIdx).toBeGreaterThan(notesIdx)

    // visualStyle takes precedence over cameraLookLine.
    expect(prompt).toContain(
      "VISUAL STYLE & FINISH: Neo-noir 35mm night photography with wet slate and amber neon."
    )
    expect(prompt).not.toContain("Cooke Panchro 40mm")
    expect(prompt).toContain(buildTimeOfDayLightingLock("night"))
    expect(prompt).toContain(buildSceneDigestEditingRule(30))
    expect(prompt).toContain("@Image1 shows character Elena")
    expect(prompt).toContain(
      "Preserve exact actor faces, hair, wardrobe, vehicles, moodboard grade, and exterior/interior architectural sightlines consistently across every single cut."
    )
    expect(prompt).toContain(
      "DIRECTOR NOTES: Push wet neon reflections and tight doorway sightlines."
    )
    expect(prompt.endsWith(`FULL SCENE TO SUMMARIZE VISUALLY:\n${screenplay}`)).toBe(
      true
    )
  })

  test("falls back to cameraLookLine then default live-action style and omits optional empty blocks", () => {
    const withLookLine = buildSceneDigestPrompt({
      cameraLookLine: "Shot on 35mm Vision3 500T.",
      sceneText: "Plain prose scene without sluglines.",
    })
    expect(withLookLine).toContain(
      "VISUAL STYLE & FINISH: Shot on 35mm Vision3 500T."
    )
    expect(withLookLine).not.toContain("TIME OF DAY & LIGHTING LOCK:")
    expect(withLookLine).not.toContain("CAST & DESIGN LOCK:")
    expect(withLookLine).not.toContain("DIRECTOR NOTES:")

    const withDefault = buildSceneDigestPrompt({
      directorNotes: "X".repeat(SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH + 50),
      sceneText: "Another scene.",
    })
    expect(withDefault).toContain(
      `VISUAL STYLE & FINISH: ${DEFAULT_SCENE_DIGEST_VISUAL_STYLE}`
    )
    expect(withDefault).toContain(
      `DIRECTOR NOTES: ${"X".repeat(SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH)}`
    )
    expect(withDefault).not.toContain(
      "X".repeat(SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH + 1)
    )
  })

  test("buildSceneDigestBurstSpec returns canonical Burst G metadata", () => {
    const spec = buildSceneDigestBurstSpec({
      sceneText: "EXT. PIER - DAY\nFog lifts across the water.",
    })
    expect(spec.burstId).toBe("G")
    expect(spec.grammar).toBe("Scene Digest")
    expect(spec.title).toBe("Burst G — Scene Digest")
    expect(spec.prompt).toContain("TIME OF DAY & LIGHTING LOCK: DAY")
  })

  test("formats 60 explicit 0.5s timecoded HARD CUT shots cleanly and stays under BURST_PROMPT_MAX_LENGTH", () => {
    const sixtyShots = Array.from(
      { length: SCENE_DIGEST_SHOT_COUNT },
      (_, idx) => ({
        camera:
          idx % 2 === 0
            ? "24mm (84°), floor-level extreme wide, locked off"
            : "135mm (18°), macro insert on right third, locked off",
        visual:
          idx % 2 === 0
            ? `The bearded man (@Image1) strides past neon glass in beat ${idx + 1}.`
            : `Condensation beads slide down a frosted glass beside @Image1's hand in beat ${idx + 1}.`,
      })
    )

    const formatted = formatSceneDigestTimedShots(sixtyShots, 30)
    expect(formatted).toContain(
      "TIMED SHOTS: 60 shots, 30 seconds in total. Hard cuts every 0.5 seconds"
    )
    expect(formatted).toContain(
      "SHOT 1, 0.0–0.5s. 24mm (84°), floor-level extreme wide, locked off."
    )
    expect(formatted).toContain("\n0.5s HARD CUT\nSHOT 2, 0.5–1.0s.")
    expect(formatted).toContain("\n29.5s HARD CUT\nSHOT 60, 29.5–30.0s.")
    expect(formatted.match(/HARD CUT/g)).toHaveLength(59)
    expect(formatted).not.toContain("..")

    const refs = selectSceneDigestReferences({
      characterSheets: [
        { dataUri: "data:image/png;base64,c1", label: "Santa" },
      ],
      sceneImages: [{ dataUri: "data:image/png;base64,s1" }],
    })
    const prompt = buildSceneDigestPrompt({
      directorNotes: "Keep neon speculars crisp.",
      referenceBindings: refs.bindings,
      sceneText: "EXT. POOL DECK - NIGHT\nSanta lounges poolside.",
      shots: sixtyShots,
      visualStyle: "High-contrast 35mm neon cinematography.",
    })
    expect(prompt).toContain("VISUAL STYLE & FINISH:")
    expect(prompt).toContain("TIME OF DAY & LIGHTING LOCK: NIGHT")
    expect(prompt).toContain("EDITING RULE:")
    expect(prompt).toContain("CAST & DESIGN LOCK:")
    expect(prompt).toContain("TIMED SHOTS: 60 shots, 30 seconds in total.")
    expect(prompt).toContain("SOUND + CONSTRAINTS:")
    expect(prompt).not.toContain("FULL SCENE TO SUMMARIZE VISUALLY:")
    expect(prompt.length).toBeLessThanOrEqual(BURST_PROMPT_MAX_LENGTH)

    expect(
      submitSceneDigestShotsInputSchema.safeParse({ shots: sixtyShots }).success
    ).toBe(true)
    expect(
      submitSceneDigestShotsInputSchema.safeParse({
        shots: sixtyShots.slice(0, 59),
      }).success
    ).toBe(false)

    const plannerPrompt = buildSceneDigestPlannerSystemPrompt({
      directorNotes: "Hard wet reflections.",
      referenceBindings: refs.bindings,
      sceneBrief: "Short film about Santa procrastinating until Dec 22.",
      visualStyle: "High-contrast 35mm neon cinematography.",
    })
    expect(plannerPrompt).toContain("EXACTLY 60")
    expect(plannerPrompt).toContain("ADJACENT-CUT WHIPLASH")
    expect(plannerPrompt).toContain("submitSceneDigestShots")
    expect(plannerPrompt).toContain("@Image1")
  })
})
