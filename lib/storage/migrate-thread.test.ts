import { describe, expect, test } from "bun:test"

import { DEFAULT_BURST_VIDEO_RESOLUTION } from "@/lib/pipeline/constants"

import { migrateThreadRecord } from "./migrate-thread"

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
})
