import { describe, expect, test } from "bun:test"

import type { CastingRun, DirectorRun, WorldState } from "@/lib/pipeline/types"

import { interruptWorld } from "@/lib/world/state"

import { migrateThreadRecord } from "./migrate-thread"

const variant = (n: number, status: string, imageUrl?: string) =>
  ({
    imageUrl,
    label: "",
    prompt: "p",
    status,
    transformation: "t",
    variantNumber: n,
    wardrobe: "w",
  }) as never

describe("migrateThreadRecord", () => {
  test("in-flight casting run with variants settles to done with errored tiles", () => {
    const thread = migrateThreadRecord({
      castingRun: {
        status: "generating",
        variants: [variant(1, "ready", "/a.png"), variant(2, "generating")],
      } as CastingRun,
      id: "t",
    })
    expect(thread.castingRun?.status).toBe("done")
    expect(thread.castingRun?.variants[0].status).toBe("ready")
    expect(thread.castingRun?.variants[1].status).toBe("error")
    expect(thread.castingRun?.variants[1].error).toBe(
      "Generation interrupted before completion."
    )
  })

  test("in-flight casting run with no variants becomes an error", () => {
    const thread = migrateThreadRecord({
      castingRun: { status: "directing", variants: [] } as CastingRun,
      id: "t",
    })
    expect(thread.castingRun?.status).toBe("error")
    expect(thread.castingRun?.error).toBe("Casting run was interrupted.")
  })

  test("burst run with no clips becomes an error", () => {
    const thread = migrateThreadRecord({
      burstRun: { bursts: [], status: "waiting" },
      id: "t",
    })
    expect(thread.burstRun?.status).toBe("error")
    expect(thread.burstRun?.error).toBe("Burst shooting run was interrupted.")
  })

  test("director run with no drafts becomes an error", () => {
    const thread = migrateThreadRecord({
      directorRun: { status: "generating", videos: [] } as DirectorRun,
      id: "t",
    })
    expect(thread.directorRun?.status).toBe("error")
    expect(thread.directorRun?.error).toBe("Epic Director run was interrupted.")
  })

  test("rendering proposal resolves by whether its take exists", () => {
    const thread = migrateThreadRecord({
      directorChat: [
        {
          createdAt: 1,
          id: "m",
          proposal: {
            id: "p",
            state: "rendering",
            summary: "s",
            takeId: "gone",
            videos: [],
          },
          role: "assistant",
          text: "x",
        },
      ],
      id: "t",
    })
    expect(thread.directorChat[0].proposal?.state).toBe("pending")
  })

  test("a captioning world is kept as saved (interruptWorld handles it on load); schemaVersion stays 2", () => {
    const world = {
      buildRefined: false,
      idempotencyKey: null,
      matchStill: true,
      meshOperationId: null,
      poseOperationId: null,
      sceneStillUrl: "/generated/a.png",
      sourceCamera: null,
      splatOperationId: null,
      status: "captioning",
      views: [],
      viewsOperationId: null,
    } as WorldState
    const thread = migrateThreadRecord({ id: "t", world })
    expect(thread.schemaVersion).toBe(2)
    expect(thread.world?.status).toBe("captioning")
    const interrupted = interruptWorld(thread.world)
    expect(interrupted?.status).toBe("error")
    expect(interrupted?.failedStatus).toBe("captioning")
    expect(interrupted?.errorKind).toBe("operation")
  })

  test("generating previz becomes an error and keeps built assets", () => {
    const thread = migrateThreadRecord({
      id: "t",
      previz: {
        assets: [
          { id: "a", status: "generating" },
          { id: "b", status: "ready" },
        ],
        layout: null,
        status: "generating",
      } as never,
    })
    expect(thread.previz?.status).toBe("error")
    expect(thread.previz?.assets.map((a) => a.status)).toEqual([
      "error",
      "ready",
    ])
  })

  test("draft upscale in flight becomes a retryable error", () => {
    const thread = migrateThreadRecord({
      directorRun: {
        status: "done",
        videos: [
          {
            draftId: "d",
            draftModelId: "m",
            prompt: "p",
            status: "ready",
            upscaleStatus: "generating",
            variationNumber: 1,
            videoUrl: "/v.mp4",
          },
        ],
      } as never,
      id: "t",
    })
    const video = thread.directorRun?.videos[0]
    expect(video?.upscaleStatus).toBe("error")
    expect(video?.upscaleError).toBe("Upscale interrupted before completion.")
  })

  test("a thread saved before voices existed gets none", () => {
    expect(migrateThreadRecord({ id: "t" }).characterVoices).toEqual({})
  })

  test("saved voices are kept and malformed or out-of-range ones are dropped", () => {
    const voice = {
      audioUrl: "/generated/t/01-uploads/v.mp3",
      durationSeconds: 4,
      fileName: "v.mp3",
    }
    const thread = migrateThreadRecord({
      characterVoices: {
        1: voice,
        16: voice,
        2: { audioUrl: "" } as never,
      },
      id: "t",
    })
    expect(thread.characterVoices).toEqual({ 1: voice })
    expect(thread.schemaVersion).toBe(2)
  })
})
