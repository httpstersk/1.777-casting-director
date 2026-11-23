import { describe, expect, test } from "bun:test"

import type { CastingRun, DirectorRun } from "@/lib/pipeline/types"


import { migrateThreadRecord, restoreInterruptedThreadRuns } from "./migrate-thread"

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

  test("a thread from the retired World step still restores its scene", () => {
    const saved = {
      id: "t",
      sceneStillImage: "/generated/t/scene.png",
      schemaVersion: 2,
      world: { status: "viewing", viewsOperationId: "saved-atlas-operation" },
      worldMatchStill: true,
      worldRefined: false,
    }
    const thread = migrateThreadRecord(saved)
    expect(thread.schemaVersion).toBe(2)
    expect(thread.sceneStillImage).toBe(saved.sceneStillImage)
    expect("world" in thread).toBe(false)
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

  test("keeps direct cast and both prompt download links on reload", () => {
    const video = {
      durationSeconds: 15,
      prompt: "p",
      promptJsonUrl: "/generated/t/director/request.json",
      promptTxtUrl: "/generated/t/director/request.txt",
      stageArchitecture: "stages",
      status: "ready",
      styleLabel: "continuous",
      variationNumber: 1,
    } as const
    const thread = migrateThreadRecord({
      castingRun: {
        isDirectCast: true,
        status: "done",
        variants: [variant(1, "ready", "/portrait.png")],
      },
      directorRun: { promptsOnly: true, status: "done", videos: [video] },
      id: "t",
    })
    expect(thread.castingRun?.isDirectCast).toBe(true)
    expect(thread.directorRun?.promptsOnly).toBe(true)
    expect(thread.directorRun?.videos[0]).toMatchObject(video)
  })

  test("reopening a thread settles detached runs and keeps completed output", () => {
    const thread = migrateThreadRecord({ id: "t" })
    const restored = restoreInterruptedThreadRuns({
      ...thread,
      castingRun: {
        status: "generating",
        variants: [variant(1, "ready", "/a.png"), variant(2, "generating")],
      },
      directorRun: { status: "directing", videos: [] },
    })
    expect(restored.castingRun?.status).toBe("done")
    expect(restored.castingRun?.variants[0].imageUrl).toBe("/a.png")
    expect(restored.castingRun?.variants[1].status).toBe("error")
    expect(restored.directorRun?.status).toBe("error")
    expect(restoreInterruptedThreadRuns(restored)).toBe(restored)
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

  test("a thread saved before wardrobe fields existed defaults them cleanly", () => {
    const thread = migrateThreadRecord({ id: "t" })
    expect(thread.wardrobeImages).toEqual([])
    expect(thread.wardrobeNotes).toBe("")
    expect(thread.schemaVersion).toBe(2)
  })

  test("preserves and caps wardrobe fields on thread, castingRun, and extraCharacters", () => {
    const thread = migrateThreadRecord({
      castingRun: {
        status: "done",
        variants: [variant(1, "ready", "/a.png")],
        wardrobeImages: [
          "/generated/t/01-uploads/w1.png",
          "/generated/t/01-uploads/w2.png",
          "/generated/t/01-uploads/w3.png",
          "/generated/t/01-uploads/w4.png",
        ],
        wardrobeNotes: "camel overcoat",
      },
      extraCharacters: [
        {
          fileName: "maya.png",
          id: "ex-1",
          imageUrl: "/generated/t/01-uploads/maya.png",
          label: "Maya",
          slot: 11,
          wardrobeImages: ["/generated/t/01-uploads/dress.png"],
          wardrobeNotes: "emerald silk dress",
        },
      ],
      id: "t",
      wardrobeImages: ["/generated/t/01-uploads/w1.png", ""],
      wardrobeNotes: "camel overcoat",
    })
    expect(thread.wardrobeImages).toEqual(["/generated/t/01-uploads/w1.png"])
    expect(thread.wardrobeNotes).toBe("camel overcoat")
    expect(thread.castingRun?.wardrobeImages).toEqual([
      "/generated/t/01-uploads/w1.png",
      "/generated/t/01-uploads/w2.png",
      "/generated/t/01-uploads/w3.png",
    ])
    expect(thread.castingRun?.wardrobeNotes).toBe("camel overcoat")
    expect(thread.extraCharacters[0]?.wardrobeImages).toEqual([
      "/generated/t/01-uploads/dress.png",
    ])
    expect(thread.extraCharacters[0]?.wardrobeNotes).toBe("emerald silk dress")
  })

  test("preserves castingRun lightLock and tolerates legacy threads without it", () => {
    const withLightLock = migrateThreadRecord({
      castingRun: {
        lightLock: "Feathered soft key, 4800K, negative fill 1.5 stops under.",
        status: "done",
        variants: [variant(1, "ready", "/a.png")],
      },
      id: "t1",
    })
    expect(withLightLock.castingRun?.lightLock).toBe(
      "Feathered soft key, 4800K, negative fill 1.5 stops under."
    )

    const legacy = migrateThreadRecord({
      castingRun: {
        status: "done",
        variants: [variant(1, "ready", "/a.png")],
      },
      id: "t2",
    })
    expect(legacy.castingRun?.lightLock).toBeUndefined()
  })
})
