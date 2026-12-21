import { describe, expect, test } from "bun:test"

import {
  DEFAULT_BURST_VIDEO_RESOLUTION,
  DEFAULT_VIDEO_SHEET_RESOLUTION,
  MAX_REFERENCE_IMAGES,
  MAX_SCENE_IMAGES,
} from "@/lib/pipeline/constants"

import {
  migrateThreadRecord,
  restoreInterruptedThreadRuns,
} from "./migrate-thread"
import { collectThreadMediaUrls, rebaseThreadMediaUrls } from "./threads-db"

describe("migrateThreadRecord burstResolution", () => {
  test("defaults legacy threads without burstResolution to 1080p", () => {
    const migrated = migrateThreadRecord({ id: "legacy-thread" })
    expect(migrated.burstResolution).toBe(DEFAULT_BURST_VIDEO_RESOLUTION)
  })

  test("preserves saved burstResolution, run input resolution, and per-clip resolution", () => {
    const migrated = migrateThreadRecord({
      burstResolution: "4k",
      burstRun: {
        bursts: [
          {
            burstId: "E",
            durationSeconds: 5,
            grammar: "Framing",
            prompt: "Locked framing sweep across @Image 1 and @Image 2.",
            resolution: "720p",
            status: "ready",
            title: "Burst E — Framing",
            videoUrl: "/generated/t1/04-bursts/burst-e.mp4",
          },
          {
            burstId: "A",
            durationSeconds: 5,
            grammar: "3D Orbit",
            prompt: "Locked orbit sweep across @Image 1 and @Image 2.",
            resolution: "4k",
            status: "generating",
            title: "Burst A — 3D Orbit",
          },
        ],
        inputs: {
          burstIds: ["A", "E"],
          characterSheets: [],
          resolution: "4k",
          sceneStillImage: "/generated/t1/01-uploads/scene.jpg",
        },
        status: "generating",
      },
      id: "t1",
    })

    expect(migrated.burstResolution).toBe("4k")
    expect(migrated.burstRun?.inputs?.resolution).toBe("4k")
    expect(migrated.burstRun?.bursts[0]?.resolution).toBe("720p")
    expect(migrated.burstRun?.bursts[0]?.status).toBe("ready")
    expect(migrated.burstRun?.bursts[1]?.resolution).toBe("4k")
    expect(migrated.burstRun?.bursts[1]?.status).toBe("error")
  })

  test("falls back to burstRun.inputs.resolution when top-level burstResolution is absent", () => {
    const migrated = migrateThreadRecord({
      burstRun: {
        bursts: [],
        inputs: {
          characterSheets: [],
          resolution: "720p",
          sceneStillImage: "/generated/t2/01-uploads/scene.jpg",
        },
        status: "done",
      },
      id: "t2",
    })

    expect(migrated.burstResolution).toBe("720p")
  })

  test("preserves 480p draft burst resolution across thread, run inputs, and clips", () => {
    const migrated = migrateThreadRecord({
      burstResolution: "480p",
      burstRun: {
        bursts: [
          {
            burstId: "E",
            durationSeconds: 5,
            grammar: "Framing",
            prompt: "Locked framing sweep across @Image 1 and @Image 2.",
            resolution: "480p",
            status: "ready",
            title: "Burst E — Framing",
            videoUrl: "/generated/t3/04-bursts/burst-e.mp4",
          },
        ],
        inputs: {
          burstIds: ["E"],
          characterSheets: [],
          resolution: "480p",
          sceneStillImage: "/generated/t3/01-uploads/scene.jpg",
        },
        status: "done",
      },
      id: "t3",
    })

    expect(migrated.burstResolution).toBe("480p")
    expect(migrated.burstRun?.inputs?.resolution).toBe("480p")
    expect(migrated.burstRun?.bursts[0]?.resolution).toBe("480p")
  })

  test("preserves burst draft metadata and restores burst 1080p upscale states", () => {
    const migrated = migrateThreadRecord({
      burstResolution: "480p",
      burstRun: {
        bursts: [
          {
            burstId: "A",
            draftId: "draft-a",
            draftModelId: "bytedance/seedance-2.5/us/reference-to-video",
            durationSeconds: 5,
            grammar: "3D Orbit",
            prompt: "Locked orbit sweep across @Image 1 and @Image 2.",
            resolution: "480p",
            status: "ready",
            title: "Burst A — 3D Orbit",
            upscaledVideoUrl: "/generated/t4/04-bursts/burst-a-1080p.mp4",
            upscaleStatus: "ready",
            videoUrl: "/generated/t4/04-bursts/burst-a.mp4",
          },
          {
            burstId: "E",
            draftId: "draft-e",
            draftModelId: "bytedance/seedance-2.5/us/reference-to-video",
            durationSeconds: 5,
            grammar: "Framing",
            prompt: "Locked framing sweep across @Image 1 and @Image 2.",
            resolution: "480p",
            status: "ready",
            title: "Burst E — Framing",
            upscaleStartedAt: 1234,
            upscaleStatus: "generating",
            videoUrl: "/generated/t4/04-bursts/burst-e.mp4",
          },
        ],
        inputs: {
          burstIds: ["A", "E"],
          characterSheets: [],
          resolution: "480p",
          sceneStillImage: "/generated/t4/01-uploads/scene.jpg",
        },
        status: "done",
      },
      id: "t4",
    })

    const readyUpscaled = migrated.burstRun?.bursts[0]
    expect(readyUpscaled?.draftId).toBe("draft-a")
    expect(readyUpscaled?.draftModelId).toBe(
      "bytedance/seedance-2.5/us/reference-to-video"
    )
    expect(readyUpscaled?.upscaleStatus).toBe("ready")
    expect(readyUpscaled?.upscaledVideoUrl).toBe(
      "/generated/t4/04-bursts/burst-a-1080p.mp4"
    )

    const interruptedUpscale = migrated.burstRun?.bursts[1]
    expect(interruptedUpscale?.draftId).toBe("draft-e")
    expect(interruptedUpscale?.upscaleStatus).toBe("error")
    expect(interruptedUpscale?.upscaleError).toContain("interrupted")

    const recovered = restoreInterruptedThreadRuns({
      ...migrated,
      burstRun: migrated.burstRun
        ? {
            ...migrated.burstRun,
            bursts: migrated.burstRun.bursts.map((burst) =>
              burst.burstId === "E"
                ? {
                    ...burst,
                    upscaleError: undefined,
                    upscaleStartedAt: 5678,
                    upscaleStatus: "generating" as const,
                  }
                : burst
            ),
          }
        : null,
    })
    expect(recovered.burstRun?.bursts[1]?.upscaleStatus).toBe("error")
    expect(recovered.burstRun?.bursts[1]?.upscaleError).toContain("interrupted")
  })
})

describe("migrateThreadRecord videoSheets and voiceAuditions", () => {
  test("defaults legacy v2 threads without Step 04 fields cleanly", () => {
    const migrated = migrateThreadRecord({ id: "legacy-no-video-sheets" })
    expect(migrated.videoSheetResolution).toBe(DEFAULT_VIDEO_SHEET_RESOLUTION)
    expect(migrated.voiceAuditions).toEqual({})
    expect(migrated.characterVideoSheets).toEqual({})
    expect(migrated.characterPerformanceNotes).toEqual({})
  })

  test("preserves voice persona metadata and restores interrupted auditions and video sheets", () => {
    const migrated = migrateThreadRecord({
      characterPerformanceNotes: {
        1: "Dry laugh, twin-blade draw on the turnaround",
      },
      characterVideoSheets: {
        1: {
          draftId: "draft-1",
          draftModelId: "bytedance/seedance-2.5/us/reference-to-video",
          durationSeconds: 10,
          label: "Character 01",
          resolution: "480p",
          status: "done",
          upscaleStartedAt: 42,
          upscaleStatus: "generating",
          useInDirector: true,
          variantNumber: 1,
          videoUrl: "/generated/t5/08-video-sheets/vs-01.mp4",
        },
        2: {
          durationSeconds: 10,
          label: "Character 02",
          resolution: "720p",
          startedAt: 43,
          status: "generating",
          useInDirector: true,
          variantNumber: 2,
        },
      },
      characterVoices: {
        1: {
          audioUrl: "/generated/t5/08-video-sheets/voice-01-a.mp3",
          durationSeconds: 6.2,
          fileName: "Dry Strategist.mp3",
          personaDescription:
            "Calm, collected, quietly amused observer who speaks without haste.",
          personaTitle: "Dry Strategist",
          source: "generated",
        },
      },
      id: "t5",
      videoSheetResolution: "480p",
      voiceAuditions: {
        1: {
          characterRead: "Poised fencer with sly confidence.",
          options: [
            {
              audioUrl: "/generated/t5/08-video-sheets/voice-01-a.mp3",
              durationSeconds: 6.2,
              optionId: "A",
              personaDescription:
                "Calm, collected, quietly amused observer who speaks without haste.",
              sampleLine: "Take a breath before you draw that steel.",
              seedAudioPrompt:
                'A calm, collected observer speaks in a dry studio: "Take a breath before you draw that steel."',
              status: "ready",
              title: "Dry Strategist",
            },
            {
              optionId: "B",
              personaDescription: "Sharp, impatient tactician.",
              sampleLine: "We are burning daylight.",
              seedAudioPrompt:
                'A sharp tactician speaks in a dry studio: "We are burning daylight."',
              startedAt: 50,
              status: "generating",
              title: "Brisk Commander",
            },
          ],
          selectedOptionId: "A",
          status: "generating",
        },
      },
    })

    expect(migrated.videoSheetResolution).toBe("480p")
    expect(migrated.characterPerformanceNotes[1]).toBe(
      "Dry laugh, twin-blade draw on the turnaround"
    )
    expect(migrated.characterVoices[1]?.personaTitle).toBe("Dry Strategist")
    expect(migrated.characterVoices[1]?.source).toBe("generated")
    expect(migrated.voiceAuditions[1]?.status).toBe("done")
    expect(migrated.voiceAuditions[1]?.options[0]?.status).toBe("ready")
    expect(migrated.voiceAuditions[1]?.options[1]?.status).toBe("error")
    expect(migrated.characterVideoSheets[1]?.status).toBe("done")
    expect(migrated.characterVideoSheets[1]?.upscaleStatus).toBe("error")
    expect(migrated.characterVideoSheets[2]?.status).toBe("error")

    const recovered = restoreInterruptedThreadRuns({
      ...migrated,
      characterVideoSheets: {
        ...migrated.characterVideoSheets,
        2: {
          durationSeconds: 10,
          label: "Character 02",
          resolution: "720p",
          startedAt: 99,
          status: "directing",
          useInDirector: true,
          variantNumber: 2,
        },
      },
    })
    expect(recovered.characterVideoSheets[2]?.status).toBe("error")
    expect(recovered.characterVideoSheets[2]?.error).toContain("interrupted")
  })
})

describe("migrateThreadRecord castingRun propSheets", () => {
  test("preserves valid castingRun propSheets and drops malformed entries while keeping legacy threads readable", () => {
    const legacy = migrateThreadRecord({
      castingRun: {
        status: "done",
        variants: [],
      },
      id: "legacy-casting",
    })
    expect(legacy.castingRun?.propSheets).toBeUndefined()

    const withProps = migrateThreadRecord({
      castingRun: {
        propSheets: [
          {
            imageUrl: "/generated/t6/01-uploads/prop-necklace.png",
            label: "  Silver necklace  ",
          },
          {
            imageUrl: "",
            label: "Missing URL",
          },
          {
            imageUrl: "/generated/t6/01-uploads/prop-logo.png",
            label: "   ",
          },
        ],
        status: "done",
        variants: [],
      },
      id: "t6",
    })

    expect(withProps.castingRun?.propSheets).toEqual([
      {
        imageUrl: "/generated/t6/01-uploads/prop-necklace.png",
        label: "Silver necklace",
      },
      {
        imageUrl: "/generated/t6/01-uploads/prop-logo.png",
        label: "Prop",
      },
    ])
  })
})

describe("migrateThreadRecord multi-reference selfieImages", () => {
  test("migrates legacy single selfieImage into selfieImages and preserves multi-angle lists with capping", () => {
    const legacy = migrateThreadRecord({
      id: "legacy-selfie",
      selfieImage: "/generated/legacy-selfie/01-uploads/selfie.jpg",
    })
    expect(legacy.selfieImage).toBe(
      "/generated/legacy-selfie/01-uploads/selfie.jpg"
    )
    expect(legacy.selfieImages).toEqual([
      "/generated/legacy-selfie/01-uploads/selfie.jpg",
    ])

    const rawRefs = Array.from(
      { length: MAX_REFERENCE_IMAGES + 2 },
      (_, i) => `/generated/old-id/01-uploads/selfie-${i + 1}.jpg`
    )
    const multi = migrateThreadRecord({
      castingRun: {
        referenceImages: [rawRefs[0]!, rawRefs[1]!, rawRefs[0]!, ""],
        status: "done",
        variants: [],
      },
      id: "old-id",
      selfieImage: rawRefs[0],
      selfieImages: [...rawRefs, rawRefs[0]!],
    })

    expect(multi.selfieImages).toEqual(rawRefs.slice(0, MAX_REFERENCE_IMAGES))
    expect(multi.selfieImage).toBe(rawRefs[0])
    expect(multi.castingRun?.referenceImages).toEqual([rawRefs[0], rawRefs[1]])

    const mediaUrls = collectThreadMediaUrls(multi)
    for (const url of rawRefs.slice(0, MAX_REFERENCE_IMAGES)) {
      expect(mediaUrls).toContain(url)
    }

    const rebased = rebaseThreadMediaUrls(multi, "old-id", "2026-12-18-130000")
    expect(rebased.selfieImage).toBe(
      "/generated/2026-12-18-130000/01-uploads/selfie-1.jpg"
    )
    expect(rebased.selfieImages).toEqual(
      rawRefs
        .slice(0, MAX_REFERENCE_IMAGES)
        .map((url) => url.replace("/old-id/", "/2026-12-18-130000/"))
    )
    expect(rebased.castingRun?.referenceImages).toEqual([
      "/generated/2026-12-18-130000/01-uploads/selfie-1.jpg",
      "/generated/2026-12-18-130000/01-uploads/selfie-2.jpg",
    ])
  })

  test("preserves, collects, and rebases enhanced uploaded character voice URLs", () => {
    const migrated = migrateThreadRecord({
      characterVoices: {
        1: {
          audioUrl: "/generated/t-voice/01-uploads/voice-01-enhanced.mp3",
          durationSeconds: 5.4,
          enhancedAudioUrl:
            "/generated/t-voice/01-uploads/voice-01-enhanced.mp3",
          fileName: "actor.m4a",
          originalAudioUrl: "/generated/t-voice/01-uploads/voice-01.mp3",
          source: "uploaded",
        },
        2: {
          audioUrl: "/generated/t-voice/01-uploads/voice-02.mp3",
          durationSeconds: 4.1,
          enhancedAudioUrl: "https://evil.example/fake.mp3",
          fileName: "other.mp3",
          originalAudioUrl: "https://evil.example/raw.mp3",
          source: "uploaded",
        },
      },
      id: "t-voice",
    })

    expect(migrated.characterVoices[1]?.originalAudioUrl).toBe(
      "/generated/t-voice/01-uploads/voice-01.mp3"
    )
    expect(migrated.characterVoices[1]?.enhancedAudioUrl).toBe(
      "/generated/t-voice/01-uploads/voice-01-enhanced.mp3"
    )
    expect(migrated.characterVoices[2]?.originalAudioUrl).toBeUndefined()
    expect(migrated.characterVoices[2]?.enhancedAudioUrl).toBeUndefined()

    const mediaUrls = collectThreadMediaUrls(migrated)
    expect(mediaUrls).toContain("/generated/t-voice/01-uploads/voice-01.mp3")
    expect(mediaUrls).toContain(
      "/generated/t-voice/01-uploads/voice-01-enhanced.mp3"
    )

    const rebased = rebaseThreadMediaUrls(
      migrated,
      "t-voice",
      "2026-12-18-133000"
    )
    expect(rebased.characterVoices[1]?.audioUrl).toBe(
      "/generated/2026-12-18-133000/01-uploads/voice-01-enhanced.mp3"
    )
    expect(rebased.characterVoices[1]?.originalAudioUrl).toBe(
      "/generated/2026-12-18-133000/01-uploads/voice-01.mp3"
    )
    expect(rebased.characterVoices[1]?.enhancedAudioUrl).toBe(
      "/generated/2026-12-18-133000/01-uploads/voice-01-enhanced.mp3"
    )
  })

  test("defaults and sanitizes per-character voice accents", () => {
    const legacy = migrateThreadRecord({ id: "t-accent-legacy" })
    expect(legacy.characterVoiceAccents).toEqual({})

    const migrated = migrateThreadRecord({
      characterVoiceAccents: {
        0: "Invalid slot zero",
        1: "  Scottish  ",
        2: "   ",
        99: "Out of range",
      },
      id: "t-accent",
    })
    expect(migrated.characterVoiceAccents).toEqual({
      1: "Scottish",
    })
  })

  test("preserves videoModel on restored bursts and videoModel + resolution on restored director videos", () => {
    const migrated = migrateThreadRecord({
      burstRun: {
        bursts: [
          {
            burstId: "E",
            durationSeconds: 5,
            grammar: "framing",
            prompt: "Wide framing test",
            resolution: "720p",
            status: "ready",
            title: "Framing",
            videoModel: "kling-4.5",
            videoUrl: "/generated/t-models/04-bursts/e.mp4",
          },
        ],
        status: "done",
      },
      directorRun: {
        status: "done",
        videos: [
          {
            durationSeconds: 10,
            prompt: "Directed clip",
            resolution: "1080p",
            stageArchitecture: "3 stages",
            status: "ready",
            styleLabel: "Noir",
            variationNumber: 1,
            videoModel: "muse-video-2",
            videoUrl: "/generated/t-models/06-director/v1.mp4",
          },
        ],
      },
      id: "t-models",
    })

    expect(migrated.burstRun?.bursts[0]?.videoModel).toBe("kling-4.5")
    expect(migrated.directorRun?.videos[0]?.videoModel).toBe("muse-video-2")
    expect(migrated.directorRun?.videos[0]?.resolution).toBe("1080p")
  })

  test("preserves valid directorTechnique selection and run input while defaulting missing or invalid values", () => {
    const preserved = migrateThreadRecord({
      directorRun: {
        inputs: {
          characterSheets: [],
          directorTechnique: "scene-director-muse",
          durationSeconds: 15,
          frames: [],
          videoModel: "seedance-2.6",
        },
        status: "done",
        videos: [],
      },
      directorTechnique: "scene-director-muse",
      id: "t-technique-valid",
    })
    expect(preserved.directorTechnique).toBe("scene-director-muse")
    expect(preserved.directorRun?.inputs?.directorTechnique).toBe(
      "scene-director-muse"
    )

    const fallback = migrateThreadRecord({
      directorRun: {
        inputs: {
          characterSheets: [],
          directorTechnique: "shotcaller-v2" as never,
          durationSeconds: 15,
          frames: [],
        },
        status: "done",
        videos: [],
      },
      directorTechnique: "shotcaller-v2" as never,
      id: "t-technique-legacy",
    })
    expect(fallback.directorTechnique).toBe("auto")
    expect(fallback.directorRun?.inputs?.directorTechnique).toBeUndefined()
  })

  test("preserves Burst G (Scene Digest) 30s duration, selects, and enabledBurstIds on restore", () => {
    const migrated = migrateThreadRecord({
      burstRun: {
        bursts: [
          {
            burstId: "G",
            durationSeconds: undefined as unknown as number,
            grammar: "Scene Digest",
            prompt: "EDITING RULE: Create a rapid-fire 30-second visual scene digest.",
            resolution: "1080p",
            status: "ready",
            title: "Burst G — Scene Digest",
            videoUrl: "/generated/t-digest/04-bursts/burst-g.mp4",
          },
        ],
        inputs: {
          burstIds: ["G"],
          characterSheets: [],
          sceneStillImage: "/generated/t-digest/01-uploads/scene.jpg",
        },
        selects: {
          G: {
            burstId: "G",
            frames: [
              {
                caption: "Wide architectural exterior master",
                imageUrl: "/generated/t-digest/05-selects/select-g-01.jpg",
                timestampSeconds: 0.25,
              },
              {
                caption: "Close-up recurring prop insert",
                imageUrl: "/generated/t-digest/05-selects/select-g-60.jpg",
                timestampSeconds: 29.75,
              },
            ],
            sourceVideoUrl: "/generated/t-digest/04-bursts/burst-g.mp4",
            status: "ready",
          },
        },
        status: "done",
      },
      enabledBurstIds: ["G"],
      id: "t-digest",
    })

    expect(migrated.enabledBurstIds).toEqual(["G"])
    expect(migrated.burstRun?.bursts[0]?.burstId).toBe("G")
    expect(migrated.burstRun?.bursts[0]?.durationSeconds).toBe(30)
    expect(migrated.burstRun?.selects?.G?.frames).toHaveLength(2)
  })
})

describe("migrateThreadRecord multi-image sceneImages mood board", () => {
  test("migrates legacy single sceneStillImage into sceneImages and preserves mood board lists with capping, roles, and URL rebasing", () => {
    const legacy = migrateThreadRecord({
      id: "scene-legacy",
      sceneStillImage: "/generated/scene-legacy/01-uploads/scene-still-1.jpg",
      sceneStyleBlend: "Stale blend text",
    })
    expect(legacy.sceneImages).toEqual([
      "/generated/scene-legacy/01-uploads/scene-still-1.jpg",
    ])
    expect(legacy.sceneStillImage).toBe(
      "/generated/scene-legacy/01-uploads/scene-still-1.jpg"
    )
    // Single-still threads clear mood-board-only blend metadata.
    expect(legacy.sceneStyleBlend).toBe("")
    expect(legacy.sceneStyleRoles).toEqual([])

    const rawRefs = Array.from(
      { length: MAX_SCENE_IMAGES + 2 },
      (_, i) => `/generated/old-scene/01-uploads/mood-${i + 1}.jpg`
    )
    const moodBoard = migrateThreadRecord({
      burstRun: {
        bursts: [],
        inputs: {
          characterSheets: [],
          sceneStillImage: rawRefs[0]!,
          sceneStillImages: rawRefs.slice(0, 3),
          sceneStyleBlend:
            "Brutalist rain-wet concrete fused with warm amber tungsten halation.",
        },
        status: "done",
      },
      id: "old-scene",
      sceneImages: [...rawRefs, rawRefs[0]!],
      sceneStyleBlend:
        "Brutalist rain-wet concrete fused with warm amber tungsten halation.",
      sceneStyleRoles: [
        {
          contribution: "Wet brutalist stone geometry",
          imageIndex: 1,
          role: "Architecture",
        },
        {
          contribution: "Warm sodium-vapor backlight bloom",
          imageIndex: 2,
          role: "Lighting",
        },
        {
          contribution: "Out of range role",
          imageIndex: MAX_SCENE_IMAGES + 3,
          role: "Invalid",
        },
      ],
    })

    expect(moodBoard.sceneImages).toEqual(rawRefs.slice(0, MAX_SCENE_IMAGES))
    expect(moodBoard.sceneStillImage).toBe(rawRefs[0])
    expect(moodBoard.sceneStyleBlend).toContain("Brutalist rain-wet concrete")
    expect(moodBoard.sceneStyleRoles).toHaveLength(2)

    const collected = collectThreadMediaUrls(moodBoard)
    for (const url of rawRefs.slice(0, MAX_SCENE_IMAGES)) {
      expect(collected).toContain(url)
    }

    const rebased = rebaseThreadMediaUrls(
      moodBoard,
      "old-scene",
      "2026-12-21-170000"
    )
    expect(rebased.sceneStillImage).toBe(
      "/generated/2026-12-21-170000/01-uploads/mood-1.jpg"
    )
    expect(rebased.sceneImages).toEqual(
      rawRefs
        .slice(0, MAX_SCENE_IMAGES)
        .map((url) => url.replace("/old-scene/", "/2026-12-21-170000/"))
    )
    expect(rebased.burstRun?.inputs?.sceneStillImages).toEqual([
      "/generated/2026-12-21-170000/01-uploads/mood-1.jpg",
      "/generated/2026-12-21-170000/01-uploads/mood-2.jpg",
      "/generated/2026-12-21-170000/01-uploads/mood-3.jpg",
    ])
  })
})
