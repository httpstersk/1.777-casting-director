import { describe, expect, test } from "bun:test"

import {
  BURST_VIDEO_RESOLUTION_OPTIONS,
  BURST_VIDEO_RESOLUTIONS,
  DEFAULT_BURST_VIDEO_RESOLUTION,
  formatBurstVideoResolution,
  isBurstVideoDraftResolution,
  isBurstVideoResolution,
  resolveBurstVideoResolution,
  SEEDANCE_2_0_MAX_REFERENCE_IMAGES,
  SEEDANCE_2_0_MODEL_ID_PREFIX,
} from "./constants"
import {
  burstVideosRequestSchema,
  regenerateBurstVideoRequestSchema,
  upscaleBurstVideoRequestSchema,
} from "./schemas"
import { buildBurstVideoRequest } from "./tools"
import {
  canUpscaleDraftAsset,
  clearDraftUpscale,
  getBurstPlaybackUrl,
  hasAssetUpscaleError,
  isAssetUpscaleReady,
  isAssetUpscaling,
  markUpscaleError,
  markUpscaleGenerating,
  markUpscaleReady,
} from "@/lib/runs/asset-machine"
import type { BurstVideoResultItem } from "./types"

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
  test("exposes 480p Draft, 720p, 1080p, and 4K options backed by fal resolution identifiers", () => {
    expect(BURST_VIDEO_RESOLUTIONS).toEqual(["480p", "720p", "1080p", "4k"])
    expect(DEFAULT_BURST_VIDEO_RESOLUTION).toBe("1080p")
    expect(
      BURST_VIDEO_RESOLUTION_OPTIONS.map((option) => option.label)
    ).toEqual(["480p Draft", "720p", "1080p", "4K"])
    expect(formatBurstVideoResolution("480p")).toBe("480p Draft")
    expect(formatBurstVideoResolution("720p")).toBe("720p")
    expect(formatBurstVideoResolution("1080p")).toBe("1080p")
    expect(formatBurstVideoResolution("4k")).toBe("4K")
    expect(isBurstVideoDraftResolution("480p")).toBe(true)
    expect(isBurstVideoDraftResolution("720p")).toBe(false)
    expect(isBurstVideoDraftResolution("1080p")).toBe(false)
    expect(isBurstVideoDraftResolution("4k")).toBe(false)
  })

  test("validates and resolves burst resolution values with 1080p fallback", () => {
    expect(isBurstVideoResolution("480p")).toBe(true)
    expect(isBurstVideoResolution("720p")).toBe(true)
    expect(isBurstVideoResolution("1080p")).toBe(true)
    expect(isBurstVideoResolution("4k")).toBe(true)
    expect(isBurstVideoResolution("4K")).toBe(false)
    expect(isBurstVideoResolution("360p")).toBe(false)
    expect(isBurstVideoResolution("480p-draft")).toBe(false)
    expect(isBurstVideoResolution(undefined)).toBe(false)

    expect(resolveBurstVideoResolution("480p")).toBe("480p")
    expect(resolveBurstVideoResolution("720p")).toBe("720p")
    expect(resolveBurstVideoResolution("4k")).toBe("4k")
    expect(resolveBurstVideoResolution("invalid")).toBe("1080p")
    expect(resolveBurstVideoResolution(undefined)).toBe("1080p")
  })
})

describe("buildBurstVideoRequest", () => {
  test("coerces 480p to 1080p on Seedance 2.6 without a draft flag and excludes Seedance 2.0 fallback", () => {
    const request = buildBurstVideoRequest({
      orderedReferenceImageCount: 2,
      resolution: "480p",
    })

    expect(request.resolution).toBe("1080p")
    expect(request.captureDraftId).toBe(false)
    expect(request.falOptions).toEqual({
      duration: "5",
      generate_audio: false,
      resolution: "1080p",
    })
    expect(request.candidateModelIds[0]).toBe(
      "bytedance/seedance-2.6/reference-to-video"
    )
    expect(
      request.candidateModelIds.some((id) =>
        id.startsWith(SEEDANCE_2_0_MODEL_ID_PREFIX)
      )
    ).toBe(false)
  })

  test("omits draft flag for 720p, 1080p, and 4k, keeping Seedance 2.0 fallback only for 720p within the image cap", () => {
    const req720 = buildBurstVideoRequest({
      orderedReferenceImageCount: SEEDANCE_2_0_MAX_REFERENCE_IMAGES,
      resolution: "720p",
    })
    expect(req720.falOptions.draft).toBeUndefined()
    expect(req720.falOptions.resolution).toBe("720p")
    expect(
      req720.candidateModelIds.some((id) =>
        id.startsWith(SEEDANCE_2_0_MODEL_ID_PREFIX)
      )
    ).toBe(true)

    const req720TooManyRefs = buildBurstVideoRequest({
      orderedReferenceImageCount: SEEDANCE_2_0_MAX_REFERENCE_IMAGES + 1,
      resolution: "720p",
    })
    expect(
      req720TooManyRefs.candidateModelIds.some((id) =>
        id.startsWith(SEEDANCE_2_0_MODEL_ID_PREFIX)
      )
    ).toBe(false)

    for (const resolution of ["1080p", "4k"] as const) {
      const req = buildBurstVideoRequest({
        orderedReferenceImageCount: 2,
        resolution,
      })
      expect(req.falOptions.draft).toBeUndefined()
      expect(req.falOptions.resolution).toBe(resolution)
      expect(
        req.candidateModelIds.some((id) =>
          id.startsWith(SEEDANCE_2_0_MODEL_ID_PREFIX)
        )
      ).toBe(false)
    }
  })
})

describe("burst video request schemas", () => {
  test("accepts valid resolutions and omitted resolution on POST /api/burst-videos", () => {
    for (const resolution of [
      undefined,
      "480p",
      "720p",
      "1080p",
      "4k",
    ] as const) {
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
    for (const badResolution of ["360p", "480p-draft", "4K", "2160p"]) {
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
    for (const resolution of ["480p", "4k"] as const) {
      const parsed = regenerateBurstVideoRequestSchema.safeParse({
        burst: VALID_BURST_ITEM,
        characterSheets: [VALID_CHARACTER_SHEET],
        resolution,
        sceneStillDataUri: VALID_SCENE_STILL,
      })
      expect(parsed.success).toBe(true)
      if (parsed.success) {
        expect(parsed.data.resolution).toBe(resolution)
      }
    }
  })

  test("validates POST /api/burst-videos/upscale payloads for Seedance 2.5 draft endpoints", () => {
    for (const draftModelId of [
      "bytedance/seedance-2.5/us/reference-to-video",
      "bytedance/seedance-2.5/reference-to-video",
    ] as const) {
      const parsed = upscaleBurstVideoRequestSchema.safeParse({
        burstId: "E",
        draftId: "draft-123",
        draftModelId,
        threadId: "thread-1",
      })
      expect(parsed.success).toBe(true)
    }

    const rejectedSeedance20 = upscaleBurstVideoRequestSchema.safeParse({
      burstId: "E",
      draftId: "draft-123",
      draftModelId: "bytedance/seedance-2.0/fast/reference-to-video",
    })
    expect(rejectedSeedance20.success).toBe(false)

    const rejectedBurstId = upscaleBurstVideoRequestSchema.safeParse({
      burstId: "Z",
      draftId: "draft-123",
      draftModelId: "bytedance/seedance-2.5/us/reference-to-video",
    })
    expect(rejectedBurstId.success).toBe(false)
  })
})

describe("burst draft upscale state helpers", () => {
  const readyDraftBurst: BurstVideoResultItem = {
    ...VALID_BURST_ITEM,
    draftId: "draft-e-1",
    draftModelId: "bytedance/seedance-2.5/us/reference-to-video",
    durationSeconds: 5,
    resolution: "480p",
    status: "ready",
    videoUrl: "/generated/thread-1/04-bursts/burst-e.mp4",
  }

  test("only enables upscaling for ready bursts with draft metadata and swaps playback URL on completion", () => {
    expect(canUpscaleDraftAsset(readyDraftBurst)).toBe(true)
    expect(getBurstPlaybackUrl(readyDraftBurst)).toBe(readyDraftBurst.videoUrl)

    const nonDraftBurst: BurstVideoResultItem = {
      ...VALID_BURST_ITEM,
      durationSeconds: 5,
      resolution: "1080p",
      status: "ready",
      videoUrl: "/generated/thread-1/04-bursts/burst-e.mp4",
    }
    expect(canUpscaleDraftAsset(nonDraftBurst)).toBe(false)

    const upscaling = markUpscaleGenerating(readyDraftBurst, 1000)
    expect(isAssetUpscaling(upscaling)).toBe(true)
    expect(canUpscaleDraftAsset(upscaling)).toBe(false)
    expect(getBurstPlaybackUrl(upscaling)).toBe(readyDraftBurst.videoUrl)

    const failed = markUpscaleError(upscaling, "Draft expired")
    expect(hasAssetUpscaleError(failed)).toBe(true)
    expect(canUpscaleDraftAsset(failed)).toBe(true)

    const upscaledUrl = "/generated/thread-1/04-bursts/burst-e-1080p.mp4"
    const completed = markUpscaleReady(upscaling, upscaledUrl)
    expect(isAssetUpscaleReady(completed)).toBe(true)
    expect(canUpscaleDraftAsset(completed)).toBe(false)
    expect(getBurstPlaybackUrl(completed)).toBe(upscaledUrl)

    const cleared = clearDraftUpscale(completed)
    expect(cleared.draftId).toBeUndefined()
    expect(cleared.draftModelId).toBeUndefined()
    expect(cleared.upscaledVideoUrl).toBeUndefined()
    expect(cleared.upscaleStatus).toBeUndefined()
    expect(canUpscaleDraftAsset(cleared)).toBe(false)
  })
})
