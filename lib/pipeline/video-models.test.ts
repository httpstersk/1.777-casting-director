import { describe, expect, test } from "bun:test"

import { formatPromptForVideoModel } from "@/lib/utils"

import {
  DEFAULT_VIDEO_MODEL,
  DIRECTOR_DRAFT_COMPLETE_MODEL_IDS,
  formatBurstVideoResolutionForModel,
  getBurstVideoResolutionOptionsForModel,
  isBurstVideoDraftResolutionForModel,
  isVideoModelId,
  resolveBurstVideoResolutionForModel,
  resolveVideoModelId,
  resolveVideoModelOption,
  VIDEO_MODEL_IDS,
  VIDEO_MODEL_OPTIONS,
} from "./constants"
import type { DirectorReferenceSet } from "./director-references"
import { buildDraftCompletionPayload } from "./draft-completion"
import { rewriteFalQueueUrl } from "./fal-client"
import {
  burstVideosRequestSchema,
  directorVideosRequestSchema,
  generateVoiceOptionsInputSchema,
  regenerateBurstVideoRequestSchema,
  regenerateDirectorVideoRequestSchema,
  regenerateVideoSheetRequestSchema,
  retryVoiceOptionRequestSchema,
  upscaleBurstVideoRequestSchema,
  upscaleDirectorVideoRequestSchema,
  upscaleVideoSheetRequestSchema,
  videoSheetRequestSchema,
  voiceDesignRequestSchema,
} from "./schemas"
import {
  buildBurstVideoRequest,
  buildDirectorVideoRequest,
  buildVideoSheetRequest,
} from "./tools"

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
const VALID_DIRECTOR_FRAME = {
  burstId: "E" as const,
  caption: "Wide establishing still",
  imageUrl: "/generated/thread-1/05-selects/select-e-01.jpg",
  timestampSeconds: 1.5,
}
const VALID_DIRECTOR_VIDEO = {
  prompt:
    "CAMERA: Locked 35mm lens on @Image 1 standing inside @Image 2 as rain falls past the glass window.",
  stageArchitecture: "0–15s: @Image 1 steps toward the window.",
  styleLabel: "Continuous take — slow push-in",
  variationNumber: 1 as const,
}

const DIRECTOR_REFERENCES: DirectorReferenceSet = {
  frameDataUris: [
    "data:image/jpeg;base64,FRAME1",
    "data:image/jpeg;base64,FRAME2",
  ],
  orderedReferenceImages: [
    "data:image/png;base64,SHEET1",
    "data:image/jpeg;base64,FRAME1",
    "data:image/jpeg;base64,FRAME2",
  ],
  sheetDataUris: ["data:image/png;base64,SHEET1"],
  voices: [
    {
      audioDataUri: "data:audio/mpeg;base64,VOICE1",
      audioNumber: 1,
      imageNumber: 1,
      label: "Character 01",
    },
  ],
}

describe("video model helpers", () => {
  test("exposes Seedance 2.6 as the default followed by HappyWan, Muse Video 2, and Kling 4.5", () => {
    expect(DEFAULT_VIDEO_MODEL).toBe("seedance-2.6")
    expect(VIDEO_MODEL_IDS).toEqual([
      "seedance-2.6",
      "happy-wan",
      "muse-video-2",
      "kling-4.5",
    ])
    expect(
      VIDEO_MODEL_OPTIONS.map((option) => ({
        defaultBurstResolution: option.defaultBurstResolution,
        directorResolution: option.directorResolution,
        endpointId: option.endpointId,
        id: option.id,
        inputMode: option.inputMode,
        label: option.label,
        promptSyntax: option.promptSyntax,
        supportsDraftUpscale: option.supportsDraftUpscale,
        supportsVoiceReferences: option.supportsVoiceReferences,
      }))
    ).toEqual([
      {
        defaultBurstResolution: "1080p",
        directorResolution: "1080p",
        endpointId: "bytedance/seedance-2.6/reference-to-video",
        id: "seedance-2.6",
        inputMode: "reference",
        label: "Seedance 2.6",
        promptSyntax: "at-tags",
        supportsDraftUpscale: false,
        supportsVoiceReferences: true,
      },
      {
        defaultBurstResolution: "1080p",
        directorResolution: "1080p",
        endpointId: "alibaba/happy-wan/reference-to-video",
        id: "happy-wan",
        inputMode: "reference",
        label: "HappyWan",
        promptSyntax: "plain-words",
        supportsDraftUpscale: false,
        supportsVoiceReferences: true,
      },
      {
        defaultBurstResolution: "720p",
        directorResolution: "720p",
        endpointId: "meta/muse-video-2/reference-to-video",
        id: "muse-video-2",
        inputMode: "reference",
        label: "Muse Video 2",
        promptSyntax: "at-tags",
        supportsDraftUpscale: false,
        supportsVoiceReferences: true,
      },
      {
        defaultBurstResolution: "1080p",
        directorResolution: "480p",
        endpointId: "kling/v4.5-preview/image-to-video",
        id: "kling-4.5",
        inputMode: "image-to-video",
        label: "Kling 4.5",
        promptSyntax: "start-frame-only",
        supportsDraftUpscale: true,
        supportsVoiceReferences: false,
      },
    ])
  })

  test("validates and resolves video model ids with Seedance 2.6 fallback", () => {
    expect(isVideoModelId("seedance-2.6")).toBe(true)
    expect(isVideoModelId("seedance-2.5")).toBe(false)
    expect(isVideoModelId("happy-wan")).toBe(true)
    expect(isVideoModelId("muse-video-2")).toBe(true)
    expect(isVideoModelId("kling-4.5")).toBe(true)
    expect(isVideoModelId("kling-4")).toBe(false)
    expect(isVideoModelId("")).toBe(false)
    expect(isVideoModelId(undefined)).toBe(false)

    expect(resolveVideoModelId("happy-wan")).toBe("happy-wan")
    expect(resolveVideoModelId("muse-video-2")).toBe("muse-video-2")
    expect(resolveVideoModelId("kling-4.5")).toBe("kling-4.5")
    expect(resolveVideoModelId("seedance-2.5")).toBe("seedance-2.6")
    expect(resolveVideoModelId("invalid")).toBe("seedance-2.6")
    expect(resolveVideoModelId(undefined)).toBe("seedance-2.6")

    expect(resolveVideoModelOption(undefined).id).toBe("seedance-2.6")
    expect(resolveVideoModelOption("happy-wan").endpointId).toBe(
      "alibaba/happy-wan/reference-to-video"
    )
    expect(resolveVideoModelOption("muse-video-2").endpointId).toBe(
      "meta/muse-video-2/reference-to-video"
    )
    expect(resolveVideoModelOption("kling-4.5").endpointId).toBe(
      "kling/v4.5-preview/image-to-video"
    )
  })

  test("coerces burst resolutions and draft labels per model", () => {
    expect(resolveBurstVideoResolutionForModel("480p", "seedance-2.6")).toBe(
      "1080p"
    )
    expect(resolveBurstVideoResolutionForModel("720p", "seedance-2.6")).toBe(
      "720p"
    )
    expect(resolveBurstVideoResolutionForModel("4k", "seedance-2.6")).toBe("4k")
    expect(resolveBurstVideoResolutionForModel("4k", "happy-wan")).toBe("1080p")
    expect(resolveBurstVideoResolutionForModel("720p", "happy-wan")).toBe(
      "720p"
    )
    expect(resolveBurstVideoResolutionForModel("480p", "muse-video-2")).toBe(
      "720p"
    )
    expect(resolveBurstVideoResolutionForModel("1080p", "muse-video-2")).toBe(
      "720p"
    )
    expect(resolveBurstVideoResolutionForModel("4k", "muse-video-2")).toBe(
      "720p"
    )
    expect(resolveBurstVideoResolutionForModel(undefined, "muse-video-2")).toBe(
      "720p"
    )
    expect(resolveBurstVideoResolutionForModel("720p", "kling-4.5")).toBe(
      "1080p"
    )
    expect(resolveBurstVideoResolutionForModel("4k", "kling-4.5")).toBe("1080p")
    expect(resolveBurstVideoResolutionForModel("480p", "kling-4.5")).toBe(
      "480p"
    )

    expect(isBurstVideoDraftResolutionForModel("480p", "seedance-2.6")).toBe(
      false
    )
    expect(isBurstVideoDraftResolutionForModel("480p", "happy-wan")).toBe(false)
    expect(isBurstVideoDraftResolutionForModel("480p", "muse-video-2")).toBe(
      false
    )
    expect(isBurstVideoDraftResolutionForModel("480p", "kling-4.5")).toBe(true)

    expect(formatBurstVideoResolutionForModel("480p", "seedance-2.6")).toBe(
      "480p"
    )
    expect(formatBurstVideoResolutionForModel("480p", "happy-wan")).toBe("480p")
    expect(formatBurstVideoResolutionForModel("720p", "muse-video-2")).toBe(
      "720p"
    )
    expect(formatBurstVideoResolutionForModel("480p", "kling-4.5")).toBe(
      "480p Draft"
    )

    expect(
      getBurstVideoResolutionOptionsForModel("seedance-2.6").map((o) => o.label)
    ).toEqual(["720p", "1080p", "4K"])
    expect(
      getBurstVideoResolutionOptionsForModel("happy-wan").map((o) => o.label)
    ).toEqual(["480p", "720p", "1080p"])
    expect(
      getBurstVideoResolutionOptionsForModel("muse-video-2").map((o) => o.label)
    ).toEqual(["720p"])
    expect(
      getBurstVideoResolutionOptionsForModel("kling-4.5").map((o) => o.label)
    ).toEqual(["480p Draft", "1080p"])
  })
})

describe("rewriteFalQueueUrl", () => {
  test("rewrites partner video endpoints mounted at queue.fal.run root", () => {
    expect(
      rewriteFalQueueUrl(
        "https://queue.fal.run/fal-ai/bytedance/seedance-2.6/reference-to-video"
      )
    ).toBe("https://queue.fal.run/bytedance/seedance-2.6/reference-to-video")

    expect(
      rewriteFalQueueUrl(
        "https://queue.fal.run/fal-ai/alibaba/happy-wan/reference-to-video"
      )
    ).toBe("https://queue.fal.run/alibaba/happy-wan/reference-to-video")

    expect(
      rewriteFalQueueUrl(
        "https://queue.fal.run/fal-ai/meta/muse-video-2/reference-to-video"
      )
    ).toBe("https://queue.fal.run/meta/muse-video-2/reference-to-video")

    expect(
      rewriteFalQueueUrl(
        "https://queue.fal.run/fal-ai/kling/v4.5-preview/image-to-video"
      )
    ).toBe("https://queue.fal.run/kling/v4.5-preview/image-to-video")

    expect(
      rewriteFalQueueUrl(
        "https://queue.fal.run/fal-ai/hunyuan3d-v3/image-to-3d"
      )
    ).toBe("https://queue.fal.run/fal-ai/hunyuan3d-v3/image-to-3d")
  })
})

describe("formatPromptForVideoModel", () => {
  test("keeps @ImageN and @AudioN unchanged for Seedance 2.6 and Muse Video 2", () => {
    const prompt = "@Image1 walks in @Image2 using @Audio1."
    for (const videoModel of ["seedance-2.6", "muse-video-2"] as const) {
      expect(
        formatPromptForVideoModel(prompt, {
          characterImageIndices: [1],
          startImageIndex: 2,
          videoModel,
        })
      ).toBe(prompt)
    }
  })

  test("converts @ImageN and @AudioN to Image N and Audio N for HappyWan", () => {
    const prompt =
      "@Image1 walks through @Image2.\n\nVOICE REFERENCES\n@Audio1 — the speaking voice of @Image1."
    expect(
      formatPromptForVideoModel(prompt, {
        characterImageIndices: [1],
        startImageIndex: 2,
        videoModel: "happy-wan",
      })
    ).toBe(
      "Image 1 walks through Image 2.\n\nVOICE REFERENCES\nAudio 1 — the speaking voice of Image 1."
    )
  })

  test("maps start frame to @image_1 and cleans unattached tags for Kling 4.5", () => {
    expect(
      formatPromptForVideoModel(
        "@Image2 walks through @Image1 holding @Image3.",
        {
          characterImageIndices: [2],
          startImageIndex: 1,
          videoModel: "kling-4.5",
        }
      )
    ).toBe("the subject walks through @image_1 holding the scene.")

    expect(
      formatPromptForVideoModel(
        "@Image1 and @Image2 talk inside @Image3 before cutting to @Image4.",
        {
          characterImageIndices: [1, 2],
          startImageIndex: 3,
          videoModel: "kling-4.5",
        }
      )
    ).toBe("subject 1 and subject 2 talk inside @image_1 before cutting to the scene.")
  })

  test("formats @VideoN per video model (keeps for Seedance, Video N for HappyWan, strips for Kling)", () => {
    const prompt =
      "CHARACTER VIDEO REFERENCES\n@Video1 — character video sheet for @Image1."
    expect(
      formatPromptForVideoModel(prompt, {
        characterImageIndices: [1],
        startImageIndex: 2,
        videoModel: "seedance-2.6",
      })
    ).toBe(prompt)
    expect(
      formatPromptForVideoModel(prompt, {
        characterImageIndices: [1],
        startImageIndex: 2,
        videoModel: "happy-wan",
      })
    ).toBe(
      "CHARACTER VIDEO REFERENCES\nVideo 1 — character video sheet for Image 1."
    )
    expect(
      formatPromptForVideoModel(prompt, {
        characterImageIndices: [1],
        startImageIndex: 2,
        videoModel: "kling-4.5",
      })
    ).not.toContain("@Video1")
  })
})

describe("buildBurstVideoRequest across video models", () => {
  const orderedRefs = [
    "data:image/jpeg;base64,SCENE",
    "data:image/png;base64,SHEET1",
  ]

  test("builds HappyWan reference-to-video burst requests with coerced resolution and integer duration", () => {
    const request = buildBurstVideoRequest({
      orderedReferenceImageCount: orderedRefs.length,
      orderedReferenceImages: orderedRefs,
      resolution: "4k",
      videoModel: "happy-wan",
    })

    expect(request.videoModel).toBe("happy-wan")
    expect(request.candidateModelIds).toEqual([
      "alibaba/happy-wan/reference-to-video",
    ])
    expect(request.aspectRatio).toBe("16:9")
    expect(request.resolution).toBe("1080p")
    expect(request.captureDraftId).toBe(false)
    expect(request.falOptions).toEqual({
      aspect_ratio: "16:9",
      audio: false,
      duration: 5,
      reference_image_urls: orderedRefs,
      resolution: "1080p",
    })
  })

  test("builds Muse Video 2 reference-to-video burst requests at fixed 720p without an audio toggle and caps at 20 images", () => {
    const manyRefs = Array.from(
      { length: 22 },
      (_, idx) => `data:image/png;base64,REF${idx + 1}`
    )
    const request = buildBurstVideoRequest({
      orderedReferenceImageCount: manyRefs.length,
      orderedReferenceImages: manyRefs,
      resolution: "1080p",
      videoModel: "muse-video-2",
    })

    expect(request.videoModel).toBe("muse-video-2")
    expect(request.candidateModelIds).toEqual([
      "meta/muse-video-2/reference-to-video",
    ])
    expect(request.aspectRatio).toBe("16:9")
    expect(request.resolution).toBe("720p")
    expect(request.captureDraftId).toBe(false)
    expect(request.falOptions).toEqual({
      aspect_ratio: "16:9",
      duration: 5,
      reference_image_urls: manyRefs.slice(0, 20),
      resolution: "720p",
    })
  })

  test("builds Kling 4.5 image-to-video burst requests with start_image_url, no aspect_ratio, and 480p draft capture", () => {
    const draftReq = buildBurstVideoRequest({
      orderedReferenceImageCount: orderedRefs.length,
      orderedReferenceImages: orderedRefs,
      resolution: "480p",
      videoModel: "kling-4.5",
    })

    expect(draftReq.videoModel).toBe("kling-4.5")
    expect(draftReq.candidateModelIds).toEqual([
      "kling/v4.5-preview/image-to-video",
    ])
    expect(draftReq.aspectRatio).toBeUndefined()
    expect(draftReq.resolution).toBe("480p")
    expect(draftReq.captureDraftId).toBe(true)
    expect(draftReq.falOptions).toEqual({
      duration: 5,
      resolution: "480p",
      start_image_url: orderedRefs[0],
    })

    const hdReq = buildBurstVideoRequest({
      orderedReferenceImageCount: orderedRefs.length,
      orderedReferenceImages: orderedRefs,
      resolution: "720p",
      videoModel: "kling-4.5",
    })
    expect(hdReq.resolution).toBe("1080p")
    expect(hdReq.captureDraftId).toBe(false)
    expect(hdReq.falOptions).toEqual({
      duration: 5,
      resolution: "1080p",
      start_image_url: orderedRefs[0],
    })
  })
})

describe("buildDirectorVideoRequest across video models", () => {
  test("builds Seedance 2.6 1080p direct request with image_urls, audio_urls, string duration, and no draft flag", () => {
    const request = buildDirectorVideoRequest({
      durationSeconds: 15,
      references: DIRECTOR_REFERENCES,
      video: VALID_DIRECTOR_VIDEO,
      videoModel: "seedance-2.6",
    })

    expect(request.videoModel).toBe("seedance-2.6")
    expect(request.candidateModelIds).toEqual([
      "bytedance/seedance-2.6/reference-to-video",
      "bytedance/seedance-2.5/us/reference-to-video",
    ])
    expect(request.aspectRatio).toBe("16:9")
    expect(request.resolution).toBe("1080p")
    expect(request.captureDraftId).toBe(false)
    expect(request.prompt).toContain("@Image1")
    expect(request.prompt).toContain("@Audio1")
    expect(request.falOptions).toEqual({
      aspect_ratio: "16:9",
      audio_urls: ["data:audio/mpeg;base64,VOICE1"],
      duration: "15",
      generate_audio: true,
      image_urls: DIRECTOR_REFERENCES.orderedReferenceImages,
      resolution: "1080p",
      task: "reference",
    })
  })

  test("builds HappyWan 1080p direct request with reference_image_urls, reference_audio_urls, and Image/Audio prompt tags", () => {
    const request = buildDirectorVideoRequest({
      durationSeconds: 20,
      references: DIRECTOR_REFERENCES,
      video: VALID_DIRECTOR_VIDEO,
      videoModel: "happy-wan",
    })

    expect(request.videoModel).toBe("happy-wan")
    expect(request.candidateModelIds).toEqual([
      "alibaba/happy-wan/reference-to-video",
    ])
    expect(request.aspectRatio).toBe("16:9")
    expect(request.resolution).toBe("1080p")
    expect(request.captureDraftId).toBe(false)
    expect(request.prompt).toContain("Image 1")
    expect(request.prompt).toContain("Audio 1")
    expect(request.prompt).not.toContain("@Image")
    expect(request.prompt).not.toContain("@Audio")
    expect(request.falOptions).toEqual({
      aspect_ratio: "16:9",
      audio: true,
      duration: 20,
      reference_audio_urls: ["data:audio/mpeg;base64,VOICE1"],
      reference_image_urls: DIRECTOR_REFERENCES.orderedReferenceImages,
      resolution: "1080p",
    })
  })

  test("builds Muse Video 2 720p direct request with @ImageN/@AudioN tags, reference_image_urls, and up to 5 reference_audio_urls", () => {
    const sixVoices = Array.from({ length: 6 }, (_, idx) => ({
      audioDataUri: `data:audio/mpeg;base64,VOICE${idx + 1}`,
      audioNumber: idx + 1,
      imageNumber: 1,
      label: `Character 0${idx + 1}`,
    }))
    const request = buildDirectorVideoRequest({
      durationSeconds: 30,
      references: {
        ...DIRECTOR_REFERENCES,
        voices: sixVoices,
      },
      video: VALID_DIRECTOR_VIDEO,
      videoModel: "muse-video-2",
    })

    expect(request.videoModel).toBe("muse-video-2")
    expect(request.candidateModelIds).toEqual([
      "meta/muse-video-2/reference-to-video",
    ])
    expect(request.aspectRatio).toBe("16:9")
    expect(request.resolution).toBe("720p")
    expect(request.captureDraftId).toBe(false)
    expect(request.prompt).toContain("@Image1")
    expect(request.prompt).toContain("@Audio1")
    expect(request.prompt).toContain("@Audio5")
    expect(request.prompt).not.toContain("@Audio6")
    expect(request.audioUrls).toHaveLength(5)
    expect(request.falOptions).toEqual({
      aspect_ratio: "16:9",
      duration: 30,
      reference_audio_urls: sixVoices.slice(0, 5).map((v) => v.audioDataUri),
      reference_image_urls: DIRECTOR_REFERENCES.orderedReferenceImages,
      resolution: "720p",
    })
  })

  test("builds Kling 4.5 480p draft request using first selected still as start_image_url and omits voices/aspect_ratio", () => {
    const request = buildDirectorVideoRequest({
      durationSeconds: 30,
      references: DIRECTOR_REFERENCES,
      video: VALID_DIRECTOR_VIDEO,
      videoModel: "kling-4.5",
    })

    expect(request.videoModel).toBe("kling-4.5")
    expect(request.candidateModelIds).toEqual([
      "kling/v4.5-preview/image-to-video",
    ])
    expect(request.aspectRatio).toBeUndefined()
    expect(request.resolution).toBe("480p")
    expect(request.captureDraftId).toBe(true)
    expect(request.audioUrls).toEqual([])
    expect(request.prompt).toContain("@image_1")
    expect(request.prompt).not.toContain("VOICE REFERENCES")
    expect(request.falOptions).toEqual({
      duration: 30,
      resolution: "480p",
      start_image_url: "data:image/jpeg;base64,FRAME1",
    })
  })

  test("attaches video_urls on Seedance 2.6 and reference_video_urls on HappyWan, omitting them on Muse Video 2 and Kling 4.5", () => {
    const refsWithVideoSheet: DirectorReferenceSet = {
      ...DIRECTOR_REFERENCES,
      videoSheets: [
        {
          imageNumber: 1,
          label: "Character 01",
          signatureNotes: "Dry laugh, twin-blade draw",
          videoNumber: 1,
          videoUrl: "https://v3.fal.media/files/test/video-sheet-01.mp4",
        },
      ],
    }

    const seedance = buildDirectorVideoRequest({
      durationSeconds: 15,
      references: refsWithVideoSheet,
      video: VALID_DIRECTOR_VIDEO,
      videoModel: "seedance-2.6",
    })
    expect(seedance.videoUrls).toEqual([
      "https://v3.fal.media/files/test/video-sheet-01.mp4",
    ])
    expect(seedance.falOptions.video_urls).toEqual([
      "https://v3.fal.media/files/test/video-sheet-01.mp4",
    ])
    expect(seedance.prompt).toContain("CHARACTER VIDEO REFERENCES")
    expect(seedance.prompt).toContain("@Video1")

    const happyWan = buildDirectorVideoRequest({
      durationSeconds: 15,
      references: refsWithVideoSheet,
      video: VALID_DIRECTOR_VIDEO,
      videoModel: "happy-wan",
    })
    expect(happyWan.falOptions.reference_video_urls).toEqual([
      "https://v3.fal.media/files/test/video-sheet-01.mp4",
    ])
    expect(happyWan.prompt).toContain("CHARACTER VIDEO REFERENCES")
    expect(happyWan.prompt).toContain("Video 1")
    expect(happyWan.prompt).not.toContain("@Video1")

    const muse = buildDirectorVideoRequest({
      durationSeconds: 15,
      references: refsWithVideoSheet,
      video: VALID_DIRECTOR_VIDEO,
      videoModel: "muse-video-2",
    })
    expect(muse.videoUrls).toEqual([])
    expect(muse.falOptions.reference_video_urls).toBeUndefined()
    expect(muse.prompt).not.toContain("CHARACTER VIDEO REFERENCES")

    const kling = buildDirectorVideoRequest({
      durationSeconds: 15,
      references: refsWithVideoSheet,
      video: VALID_DIRECTOR_VIDEO,
      videoModel: "kling-4.5",
    })
    expect(kling.videoUrls).toEqual([])
    expect(kling.falOptions.video_urls).toBeUndefined()
    expect(kling.prompt).not.toContain("CHARACTER VIDEO REFERENCES")
  })
})

describe("buildVideoSheetRequest and Step 04 schemas", () => {
  test("builds 10s character video sheet requests across models with audio binding and draft capture", () => {
    const videoSheet = {
      prompt:
        "50/50 split-screen continuous 10s take: LEFT PANEL (TALKING CLOSE-UP): locked 85mm close-up of @Image1 speaking calmly. RIGHT PANEL (SILENT TURNAROUND): simultaneous locked 50mm silent full-body 360 turnaround.",
      signatureMoveSummary: "Smooth twin-blade draw during the rear profile turn.",
      spokenLine: "You brought two guards for a polite conversation?",
    }

    const seedance720 = buildVideoSheetRequest({
      label: "Character 01",
      resolution: "720p",
      sheetDataUri: "data:image/png;base64,SHEET1",
      videoModel: "seedance-2.6",
      videoSheet,
      voiceDataUri: "data:audio/mpeg;base64,VOICE1",
    })
    expect(seedance720.resolution).toBe("720p")
    expect(seedance720.captureDraftId).toBe(false)
    expect(seedance720.prompt).toContain("VOICE REFERENCES")
    expect(seedance720.prompt).toContain("@Audio1")
    expect(seedance720.falOptions).toEqual({
      aspect_ratio: "16:9",
      audio_urls: ["data:audio/mpeg;base64,VOICE1"],
      duration: "10",
      generate_audio: true,
      image_urls: ["data:image/png;base64,SHEET1"],
      resolution: "720p",
      task: "reference",
    })

    const seedanceCoerced = buildVideoSheetRequest({
      label: "Character 01",
      resolution: "480p",
      sheetDataUri: "data:image/png;base64,SHEET1",
      videoModel: "seedance-2.6",
      videoSheet,
      voiceDataUri: "data:audio/mpeg;base64,VOICE1",
    })
    expect(seedanceCoerced.resolution).toBe("1080p")
    expect(seedanceCoerced.captureDraftId).toBe(false)
    expect(seedanceCoerced.falOptions.draft).toBeUndefined()

    const klingDraft = buildVideoSheetRequest({
      label: "Character 01",
      resolution: "480p",
      sheetDataUri: "data:image/png;base64,SHEET1",
      videoModel: "kling-4.5",
      videoSheet,
      voiceDataUri: "data:audio/mpeg;base64,VOICE1",
    })
    expect(klingDraft.resolution).toBe("480p")
    expect(klingDraft.captureDraftId).toBe(true)

    const happyWan = buildVideoSheetRequest({
      label: "Character 01",
      resolution: "1080p",
      sheetDataUri: "data:image/png;base64,SHEET1",
      videoModel: "happy-wan",
      videoSheet,
      voiceDataUri: "data:audio/mpeg;base64,VOICE1",
    })
    expect(happyWan.prompt).toContain("Image 1")
    expect(happyWan.prompt).toContain("Audio 1")
    expect(happyWan.falOptions.reference_audio_urls).toEqual([
      "data:audio/mpeg;base64,VOICE1",
    ])
  })

  test("validates voice design, video sheet, and video sheet upscale schemas", () => {
    expect(
      voiceDesignRequestSchema.safeParse({
        directionNote: "Calm, collected, dry laugh",
        label: "Character 01",
        sheetImageUrl: "/generated/t1/03-sheets/sheet-01.jpg",
        slot: 1,
      }).success
    ).toBe(true)

    expect(
      retryVoiceOptionRequestSchema.safeParse({
        option: {
          optionId: "A",
          personaDescription:
            "Calm, collected observer who speaks with unhurried dry wit and quiet amusement.",
          sampleLine:
            "You brought three men to a conversation meant for two chairs.",
          seedAudioPrompt:
            'A calm, collected observer with unhurried dry wit speaks in a dry close-mic studio: "You brought three men to a conversation meant for two chairs."',
          title: "Dry Strategist",
        },
        slot: 1,
      }).success
    ).toBe(true)

    expect(
      generateVoiceOptionsInputSchema.safeParse({
        characterRead: "Poised swordsman in worn dark wool with watchful eyes.",
        options: ["A", "B", "C"].map((id) => ({
          optionId: id,
          personaDescription:
            "Grounded, distinctive person with lived-in composure and a dry sense of humor.",
          sampleLine:
            "Keep your hand off the hilt until you actually intend to finish what you start.",
          seedAudioPrompt:
            'A composed, dryly amused speaker talks directly into a close studio mic with zero ambience: "Keep your hand off the hilt until you actually intend to finish what you start."',
          title: `Persona ${id}`,
        })),
      }).success
    ).toBe(true)

    expect(
      generateVoiceOptionsInputSchema.safeParse({
        characterRead: "Poised swordsman in worn dark wool with watchful eyes.",
        options: ["A", "A", "C"].map((id) => ({
          optionId: id,
          personaDescription:
            "Grounded, distinctive person with lived-in composure and a dry sense of humor.",
          sampleLine:
            "Keep your hand off the hilt until you actually intend to finish what you start.",
          seedAudioPrompt:
            'A composed speaker talks directly into a close studio mic with zero ambience: "Keep your hand off the hilt until you actually intend to finish what you start."',
          title: `Persona ${id}`,
        })),
      }).success
    ).toBe(false)

    expect(
      videoSheetRequestSchema.safeParse({
        label: "Character 01",
        resolution: "720p",
        sheetImageUrl: "/generated/t1/03-sheets/sheet-01.jpg",
        signatureNotes: "Dry laugh, spins twin blades smoothly",
        slot: 1,
        voiceAudioUrl: "/generated/t1/08-video-sheets/voice-01-a.mp3",
      }).success
    ).toBe(true)

    expect(
      regenerateVideoSheetRequestSchema.safeParse({
        label: "Character 01",
        resolution: "480p",
        sheetImageUrl: "/generated/t1/03-sheets/sheet-01.jpg",
        slot: 1,
        videoSheet: {
          prompt:
            "50/50 split-screen in a charcoal studio: LEFT PANEL (TALKING CLOSE-UP): locked 85mm close-up of @Image1 speaking. RIGHT PANEL (SILENT TURNAROUND): simultaneous locked 50mm silent full-body 360 turnaround with signature blade draw.",
          signatureMoveSummary: "Smooth twin-blade draw during the turnaround.",
          spokenLine: "You brought two guards for a polite conversation?",
        },
        voiceAudioUrl: "/generated/t1/08-video-sheets/voice-01-a.mp3",
      }).success
    ).toBe(true)

    expect(
      upscaleVideoSheetRequestSchema.safeParse({
        draftId: "draft-vs-1",
        draftModelId: "bytedance/seedance-2.5/us/reference-to-video",
        slot: 1,
      }).success
    ).toBe(true)
  })
})

describe("draft completion payloads and schemas", () => {
  test("maps Kling 4.5 drafts to draft-to-video without resolution and Seedance drafts with resolution", () => {
    expect(
      DIRECTOR_DRAFT_COMPLETE_MODEL_IDS["kling/v4.5-preview/image-to-video"]
    ).toBe("kling/v4.5-preview/draft-to-video")

    expect(
      buildDraftCompletionPayload({
        draftId: "draft-seedance",
        draftModelId: "bytedance/seedance-2.5/us/reference-to-video",
        resolution: "1080p",
      })
    ).toEqual({
      draft_id: "draft-seedance",
      resolution: "1080p",
    })

    expect(
      buildDraftCompletionPayload({
        draftId: "draft-kling",
        draftModelId: "kling/v4.5-preview/image-to-video",
        resolution: "1080p",
      })
    ).toEqual({
      draft_id: "draft-kling",
    })
  })

  test("validates videoModel and Kling 4.5 upscale payloads across request schemas", () => {
    for (const videoModel of [
      undefined,
      "seedance-2.6",
      "happy-wan",
      "muse-video-2",
      "kling-4.5",
    ] as const) {
      expect(
        burstVideosRequestSchema.safeParse({
          characterSheets: [VALID_CHARACTER_SHEET],
          sceneStillDataUri: VALID_SCENE_STILL,
          videoModel,
        }).success
      ).toBe(true)

      expect(
        regenerateBurstVideoRequestSchema.safeParse({
          burst: VALID_BURST_ITEM,
          characterSheets: [VALID_CHARACTER_SHEET],
          sceneStillDataUri: VALID_SCENE_STILL,
          videoModel,
        }).success
      ).toBe(true)

      expect(
        directorVideosRequestSchema.safeParse({
          characterSheets: [VALID_CHARACTER_SHEET],
          durationSeconds: 15,
          frames: [VALID_DIRECTOR_FRAME],
          videoModel,
        }).success
      ).toBe(true)

      expect(
        regenerateDirectorVideoRequestSchema.safeParse({
          characterSheets: [VALID_CHARACTER_SHEET],
          durationSeconds: 15,
          frames: [VALID_DIRECTOR_FRAME],
          video: VALID_DIRECTOR_VIDEO,
          videoModel,
        }).success
      ).toBe(true)
    }

    expect(
      burstVideosRequestSchema.safeParse({
        characterSheets: [VALID_CHARACTER_SHEET],
        sceneStillDataUri: VALID_SCENE_STILL,
        videoModel: "unknown-video-model",
      }).success
    ).toBe(false)

    expect(
      upscaleBurstVideoRequestSchema.safeParse({
        burstId: "E",
        draftId: "kling-draft-1",
        draftModelId: "kling/v4.5-preview/image-to-video",
      }).success
    ).toBe(true)

    expect(
      upscaleDirectorVideoRequestSchema.safeParse({
        draftId: "kling-draft-2",
        draftModelId: "kling/v4.5-preview/image-to-video",
        variationNumber: 1,
      }).success
    ).toBe(true)
  })

  test("formatPromptForVideoModel maps shifted character indices accurately in multi-image mood board mode", () => {
    // 3 mood board refs (@Image 1..3) + 2 character sheets (@Image 4, @Image 5)
    const prompt =
      "Blend style from @Image 1, @Image 2, and @Image 3. Place @Image 4 beside @Image 5."
    const klingFormatted = formatPromptForVideoModel(prompt, {
      characterImageIndices: [4, 5],
      startImageIndex: 1,
      videoModel: "kling-4.5",
    })
    expect(klingFormatted).toBe(
      "Blend style from @image_1, the scene, and the scene. Place subject 1 beside subject 2."
    )

    const happyWanFormatted = formatPromptForVideoModel(prompt, {
      characterImageIndices: [4, 5],
      startImageIndex: 1,
      videoModel: "happy-wan",
    })
    expect(happyWanFormatted).toBe(
      "Blend style from Image 1, Image 2, and Image 3. Place Image 4 beside Image 5."
    )
  })
})
