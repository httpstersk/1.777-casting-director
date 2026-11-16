import { describe, expect, test } from "bun:test"

import { withCastVoices } from "./cast-selectors"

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
