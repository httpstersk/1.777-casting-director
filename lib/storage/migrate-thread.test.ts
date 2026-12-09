import { describe, expect, test } from "bun:test"

import { DEFAULT_BURST_VIDEO_RESOLUTION } from "@/lib/pipeline/constants"

import {
  migrateThreadRecord,
  restoreInterruptedThreadRuns,
} from "./migrate-thread"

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
