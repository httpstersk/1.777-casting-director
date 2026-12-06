import { describe, expect, test } from "bun:test"

import {
  BURST_VIDEO_RESOLUTION_OPTIONS,
  BURST_VIDEO_RESOLUTIONS,
  DEFAULT_BURST_VIDEO_RESOLUTION,
  formatBurstVideoResolution,
  isBurstVideoResolution,
  resolveBurstVideoResolution,
} from "./constants"
import {
  burstVideosRequestSchema,
  regenerateBurstVideoRequestSchema,
} from "./schemas"

const VALID_SCENE_STILL = "/generated/thread-1/01-uploads/scene.jpg"
const VALID_CHARACTER_SHEET = {
  label: "Character 01",
  sheetImageUrl: "/generated/thread-1/03-sheets/sheet-01.jpg",
  variantNumber: 1,
}
const VALID_BURST_ITEM = {
  burstId: "E" as const,
  grammar: "Framing",
  prompt:
    "Continuous 5-second framing sweep anchored to @Image 1 and @Image 2 with locked lighting.",
  title: "Burst E — Framing",
}

describe("burst video resolution helpers", () => {
  test("exposes 720p, 1080p, and 4K options backed by fal resolution identifiers", () => {
    expect(BURST_VIDEO_RESOLUTIONS).toEqual(["720p", "1080p", "4k"])
    expect(DEFAULT_BURST_VIDEO_RESOLUTION).toBe("1080p")
    expect(
      BURST_VIDEO_RESOLUTION_OPTIONS.map((option) => option.label)
    ).toEqual(["720p", "1080p", "4K"])
    expect(formatBurstVideoResolution("720p")).toBe("720p")
    expect(formatBurstVideoResolution("1080p")).toBe("1080p")
    expect(formatBurstVideoResolution("4k")).toBe("4K")
  })

  test("validates and resolves burst resolution values with 1080p fallback", () => {
    expect(isBurstVideoResolution("720p")).toBe(true)
    expect(isBurstVideoResolution("1080p")).toBe(true)
    expect(isBurstVideoResolution("4k")).toBe(true)
    expect(isBurstVideoResolution("4K")).toBe(false)
    expect(isBurstVideoResolution("480p")).toBe(false)
    expect(isBurstVideoResolution(undefined)).toBe(false)

    expect(resolveBurstVideoResolution("720p")).toBe("720p")
    expect(resolveBurstVideoResolution("4k")).toBe("4k")
    expect(resolveBurstVideoResolution("invalid")).toBe("1080p")
    expect(resolveBurstVideoResolution(undefined)).toBe("1080p")
  })
})

describe("burst video request schemas", () => {
  test("accepts valid resolutions and omitted resolution on POST /api/burst-videos", () => {
    for (const resolution of [undefined, "720p", "1080p", "4k"] as const) {
      const parsed = burstVideosRequestSchema.safeParse({
        characterSheets: [VALID_CHARACTER_SHEET],
        ...(resolution ? { resolution } : {}),
        sceneStillDataUri: VALID_SCENE_STILL,
      })
      expect(parsed.success).toBe(true)
      if (parsed.success) {
        expect(parsed.data.resolution).toBe(resolution)
      }
    }
  })

  test("rejects unsupported resolutions on POST and PUT /api/burst-videos", () => {
    for (const badResolution of ["480p", "4K", "2160p"]) {
      const postResult = burstVideosRequestSchema.safeParse({
        characterSheets: [VALID_CHARACTER_SHEET],
        resolution: badResolution,
        sceneStillDataUri: VALID_SCENE_STILL,
      })
      expect(postResult.success).toBe(false)

      const putResult = regenerateBurstVideoRequestSchema.safeParse({
        burst: VALID_BURST_ITEM,
        characterSheets: [VALID_CHARACTER_SHEET],
        resolution: badResolution,
        sceneStillDataUri: VALID_SCENE_STILL,
      })
      expect(putResult.success).toBe(false)
    }
  })

  test("accepts valid resolutions on PUT /api/burst-videos regeneration payload", () => {
    const parsed = regenerateBurstVideoRequestSchema.safeParse({
      burst: VALID_BURST_ITEM,
      characterSheets: [VALID_CHARACTER_SHEET],
      resolution: "4k",
      sceneStillDataUri: VALID_SCENE_STILL,
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.resolution).toBe("4k")
    }
  })
})
