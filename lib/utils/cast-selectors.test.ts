import { describe, expect, test } from "bun:test"

import { DIRECT_CAST_VARIANT } from "@/lib/pipeline/constants"

import {
  buildExtraCharacterVariant,
  resolveDirectWardrobeText,
  withCastVoices,
} from "./cast-selectors"

const sheet = (variantNumber: number) => ({
  label: `Character ${variantNumber}`,
  sheetImageUrl: `/generated/t/03-sheets/${variantNumber}.png`,
  variantNumber,
})

describe("withCastVoices", () => {
  test("attaches the voice of the matching slot and leaves the rest undefined", () => {
    const result = withCastVoices([sheet(1), sheet(2), sheet(12)], {
      12: {
        audioUrl: "/generated/t/01-uploads/v.mp3",
        durationSeconds: 5,
        fileName: "v.mp3",
      },
    })
    expect(result.map((ref) => ref.voiceAudioUrl)).toEqual([
      undefined,
      undefined,
      "/generated/t/01-uploads/v.mp3",
    ])
    expect(result[0]).toHaveProperty("voiceAudioUrl")
  })

  test("keeps the sheet fields untouched", () => {
    const [ref] = withCastVoices([sheet(3)], {})
    expect(ref).toMatchObject(sheet(3))
  })
})

describe("resolveDirectWardrobeText & buildExtraCharacterVariant", () => {
  test("falls back to DIRECT_CAST_VARIANT.wardrobe when no wardrobe is supplied", () => {
    expect(resolveDirectWardrobeText(undefined, false)).toBe(
      DIRECT_CAST_VARIANT.wardrobe
    )
    expect(resolveDirectWardrobeText("   ", false)).toBe(
      DIRECT_CAST_VARIANT.wardrobe
    )
  })

  test("overrides portrait clothing when only text notes are supplied", () => {
    const result = resolveDirectWardrobeText(
      "navy wool peacoat and black boots",
      false
    )
    expect(result).toContain("overriding any clothing shown in the reference portrait")
    expect(result).toContain("navy wool peacoat and black boots")
  })

  test("references attached wardrobe images when only images are supplied", () => {
    expect(resolveDirectWardrobeText("", true)).toContain(
      "attached wardrobe reference image(s)"
    )
  })

  test("uses trimmed text directly when both notes and wardrobe images are supplied", () => {
    expect(resolveDirectWardrobeText("  cropped denim jacket  ", true)).toBe(
      "cropped denim jacket"
    )
  })

  test("buildExtraCharacterVariant propagates optional wardrobe notes and images", () => {
    const variant = buildExtraCharacterVariant({
      fileName: "alex.png",
      id: "extra-1",
      imageUrl: "/generated/t/01-uploads/alex.png",
      label: "Alex",
      slot: 11,
      wardrobeImages: ["/generated/t/01-uploads/coat.png"],
      wardrobeNotes: "charcoal trench coat",
    })
    expect(variant.label).toBe("Alex")
    expect(variant.variantNumber).toBe(11)
    expect(variant.wardrobe).toBe("charcoal trench coat")
  })
})
