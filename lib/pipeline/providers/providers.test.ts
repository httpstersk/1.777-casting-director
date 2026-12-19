import { describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import {
  IMAGE_MODEL_IDS,
  VIDEO_MODEL_IDS,
} from "../constants"
import {
  getImageModelEndpoint,
  getVideoModelEndpoint,
  isCapabilityAvailable,
  isImageModelAvailable,
  isVideoModelAvailable,
  resolveImageModelForProvider,
  resolveVideoModelForProvider,
} from "./availability"
import { encodeDraftId, parseDraftId } from "./draft-id"
import { pikaAdapter, runPikaModel } from "./pika"
import {
  getAllProviderKeyStatuses,
  ProviderApiKeyMissingError,
  saveProviderApiKey,
} from "./provider-credentials"
import { MEDIA_PROVIDER_IDS, MEDIA_PROVIDERS } from "./provider-ids"
import { replicateAdapter, runReplicateModel, toBracketTags } from "./replicate"
import { runSunraModel, sunraAdapter } from "./sunra"

/** Deletes every provider key variable, so each test sets only what it needs. */
function clearProviderEnv() {
  for (const id of MEDIA_PROVIDER_IDS) {
    for (const name of MEDIA_PROVIDERS[id].envVars) delete process.env[name]
  }
}

describe("availability matrix", () => {
  test("fal offers every model and capability", () => {
    for (const id of IMAGE_MODEL_IDS) expect(isImageModelAvailable("fal", id)).toBe(true)
    for (const id of VIDEO_MODEL_IDS) expect(isVideoModelAvailable("fal", id)).toBe(true)
    for (const cap of ["draftUpscale", "previzMesh", "voiceCleanup", "voiceDesign"] as const) {
      expect(isCapabilityAvailable("fal", cap)).toBe(true)
    }
  })

  test("Replicate lacks Seedream 5.5, Muse Video 2, and the voice and mesh steps", async () => {
    expect(isImageModelAvailable("replicate", "seedream")).toBe(false)
    expect(isVideoModelAvailable("replicate", "muse-video-2")).toBe(false)
    expect(isVideoModelAvailable("replicate", "seedance-2.6")).toBe(true)
    expect(getVideoModelEndpoint("replicate", "kling-4.5")).toBe("kwaivgi/kling-v4.5-preview")
    for (const cap of ["draftUpscale", "previzMesh", "voiceCleanup", "voiceDesign"] as const) {
      expect(isCapabilityAvailable("replicate", cap)).toBe(false)
    }
  })

  test("Pika API offers every model, voice design, and draft upscale, but no cleanup or meshes", async () => {
    for (const id of IMAGE_MODEL_IDS) expect(isImageModelAvailable("pika", id)).toBe(true)
    for (const id of VIDEO_MODEL_IDS) expect(isVideoModelAvailable("pika", id)).toBe(true)
    expect(isCapabilityAvailable("pika", "voiceDesign")).toBe(true)
    expect(isCapabilityAvailable("pika", "draftUpscale")).toBe(true)
    expect(isCapabilityAvailable("pika", "voiceCleanup")).toBe(false)
    expect(isCapabilityAvailable("pika", "previzMesh")).toBe(false)
  })

  test("Sunra offers every model, voice design, and draft upscale, but no cleanup or meshes", () => {
    for (const id of IMAGE_MODEL_IDS) expect(isImageModelAvailable("sunra", id)).toBe(true)
    for (const id of VIDEO_MODEL_IDS) expect(isVideoModelAvailable("sunra", id)).toBe(true)
    expect(getImageModelEndpoint("sunra", "seedream")).toBe("bytedance/seedream-5.5/image-editing")
    expect(getVideoModelEndpoint("sunra", "kling-4.5")).toBe("kling/kling-v4.5/image-to-video")
    expect(isCapabilityAvailable("sunra", "voiceDesign")).toBe(true)
    expect(isCapabilityAvailable("sunra", "draftUpscale")).toBe(true)
    expect(isCapabilityAvailable("sunra", "voiceCleanup")).toBe(false)
    expect(isCapabilityAvailable("sunra", "previzMesh")).toBe(false)
  })

  test("a stored unavailable choice resolves to the first available model, never a sibling swap on fal", () => {
    expect(resolveImageModelForProvider("replicate", "seedream")).toBe("nano-banana-3")
    expect(resolveVideoModelForProvider("replicate", "muse-video-2")).toBe("seedance-2.6")
    expect(resolveImageModelForProvider("fal", "seedream")).toBe("seedream")
  })

  test("draft ids keep fal bare and prefix other providers", () => {
    expect(encodeDraftId("fal", "abc")).toBe("abc")
    expect(parseDraftId("abc")).toEqual({ id: "abc", provider: "fal" })
    expect(parseDraftId(encodeDraftId("pika", "job_1"))).toEqual({ id: "job_1", provider: "pika" })
    expect(parseDraftId(encodeDraftId("sunra", "req_1"))).toEqual({ id: "req_1", provider: "sunra" })
  })
})

describe("request builders", () => {
  const image = {
    aspectRatio: "16:9" as const,
    height: 1152,
    images: ["data:image/png;base64,AA=="],
    outputFormat: "png" as const,
    prompt: "p",
    quality: "high",
    resolution: "2K" as const,
    width: 2048,
  }

  test("image payloads use each provider's field names", () => {
    expect(replicateAdapter.buildImageInput("nano-banana-3", image)).toEqual({
      aspect_ratio: "16:9",
      image_input: image.images,
      output_format: "png",
      prompt: "p",
      resolution: "2K",
    })
    expect(replicateAdapter.buildImageInput("sunburst", image)).toEqual({
      aspect_ratio: "16:9",
      input_images: image.images,
      prompt: "p",
      quality: "high",
    })
    expect(pikaAdapter.buildImageInput("seedream", image)).toMatchObject({
      image_urls: image.images,
      size: "2K",
    })
    expect(pikaAdapter.buildImageInput("nano-banana-3", image)).toMatchObject({
      image_urls: image.images,
      resolution: "2K",
    })
  })

  test("Sunra image payloads use images, with width/height for Sunburst", () => {
    expect(sunraAdapter.buildImageInput("nano-banana-3", image)).toEqual({
      aspect_ratio: "16:9",
      images: image.images,
      output_format: "png",
      prompt: "p",
      resolution: "2K",
    })
    expect(sunraAdapter.buildImageInput("seedream", image)).toEqual({
      aspect_ratio: "16:9",
      images: image.images,
      output_format: "png",
      prompt: "p",
      resolution: "2K",
    })
    expect(sunraAdapter.buildImageInput("sunburst", image)).toEqual({
      height: 1152,
      images: image.images,
      prompt: "p",
      quality: "high",
      width: 2048,
    })
  })

  const options = {
    aspect_ratio: "16:9",
    duration: "5",
    generate_audio: false,
    image_urls: ["https://x/1.png"],
    resolution: "1080p",
    task: "reference",
  }

  test("Replicate Seedance uses bracket tags and reference_* fields without fal-only params", async () => {
    const input = replicateAdapter.buildVideoInput("seedance-2.6", {
      options: { ...options, audio_urls: ["https://x/a.mp3"] },
      prompt: "@Image1 talks, voice @Audio1",
    })
    expect(input).toEqual({
      aspect_ratio: "16:9",
      duration: 5,
      generate_audio: false,
      prompt: "[Image1] talks, voice [Audio1]",
      reference_audios: ["https://x/a.mp3"],
      reference_images: ["https://x/1.png"],
      resolution: "1080p",
    })
    expect(toBracketTags("no tags")).toBe("no tags")
  })

  test("Pika payloads map ratio, tiers, and reference fields per model", async () => {
    expect(pikaAdapter.buildVideoInput("seedance-2.6", { options, prompt: "@Image1" })).toMatchObject({
      duration: 5,
      image_urls: ["https://x/1.png"],
      prompt: "@Image1",
      ratio: "16:9",
    })
    expect(
      pikaAdapter.buildVideoInput("happy-wan", {
        options: { aspect_ratio: "16:9", audio: true, duration: 5, reference_image_urls: ["https://x/1.png"], resolution: "1080p" },
        prompt: "p",
      })
    ).toMatchObject({ audio: true, reference_image_urls: ["https://x/1.png"], resolution: "1080" })
    expect(
      pikaAdapter.buildVideoInput("kling-4.5", {
        options: { duration: 5, resolution: "480p", start_image_url: "https://x/s.png" },
        prompt: "p",
      })
    ).toEqual({ duration: 5, image_url: "https://x/s.png", prompt: "p", resolution: "480p" })
    expect(
      replicateAdapter.buildVideoInput("kling-4.5", {
        options: { duration: 5, resolution: "1080p", start_image_url: "https://x/s.png" },
        prompt: "p",
      })
    ).toEqual({ duration: 5, prompt: "p", resolution: "1080p", start_image: "https://x/s.png" })
  })

  test("Sunra payloads map reference fields per model and flag 480p Kling drafts", () => {
    expect(
      sunraAdapter.buildVideoInput("seedance-2.6", {
        options: { ...options, audio_urls: ["https://x/a.mp3"] },
        prompt: "@Image1",
      })
    ).toEqual({
      duration: 5,
      generate_audio: false,
      prompt: "@Image1",
      ratio: "16:9",
      reference_audios: ["https://x/a.mp3"],
      reference_images: ["https://x/1.png"],
      resolution: "1080p",
    })
    expect(
      sunraAdapter.buildVideoInput("happy-wan", {
        options: { aspect_ratio: "16:9", audio: true, duration: 5, reference_image_urls: ["https://x/1.png"], resolution: "1080p" },
        prompt: "p",
      })
    ).toMatchObject({ audio: true, reference_image_urls: ["https://x/1.png"], resolution: "1080p" })
    expect(
      sunraAdapter.buildVideoInput("muse-video-2", {
        options: { aspect_ratio: "16:9", audio_urls: ["https://x/a.mp3"], duration: 5, image_urls: ["https://x/1.png"], resolution: "1080p" },
        prompt: "p",
      })
    ).toEqual({
      aspect_ratio: "16:9",
      duration: 5,
      prompt: "p",
      reference_audio_urls: ["https://x/a.mp3"],
      reference_image_urls: ["https://x/1.png"],
      resolution: "1080p",
    })
    expect(
      sunraAdapter.buildVideoInput("kling-4.5", {
        options: { duration: 5, resolution: "480p", start_image_url: "https://x/s.png" },
        prompt: "p",
      })
    ).toEqual({ draft: true, duration: 5, image_url: "https://x/s.png", prompt: "p", resolution: "480p" })
    expect(sunraAdapter.buildDraftCompletionInput?.("d_1")).toEqual({ draft_task_id: "d_1" })
  })
})

describe("provider clients (fake HTTP)", () => {
  const realFetch = globalThis.fetch
  let tempDir: string
  const savedEnv = { ...process.env }
  let calls: { body?: string; headers: Record<string, string>; method: string; url: string }[]

  function install(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
    calls = []
    globalThis.fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
      calls.push({
        body: typeof init.body === "string" ? init.body : undefined,
        headers: Object.fromEntries(new Headers(init.headers).entries()),
        method: init.method ?? "GET",
        url,
      })
      return handler(url, init)
    }) as typeof fetch
  }

  function sandbox() {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "cd-providers-"))
    process.env.CASTING_DIRECTOR_CREDENTIALS_PATH = path.join(tempDir, "credentials.json")
    clearProviderEnv()
    return () => {
      globalThis.fetch = realFetch
      process.env = { ...savedEnv }
      fs.rmSync(tempDir, { force: true, recursive: true })
    }
  }

  function clientTest(name: string, run: () => Promise<void> | void) {
    test(name, sandboxed(run))
  }

  function sandboxed(run: () => Promise<void> | void) {
    return async () => {
      const cleanup = sandbox()
      try {
        await run()
      } finally {
        cleanup()
      }
    }
  }

  clientTest("Replicate: submits, polls, downloads, and only sends the token to api.replicate.com", async () => {
    process.env.REPLICATE_API_TOKEN = "r8_secret"
    let polls = 0
    install((url) => {
      if (url.endsWith("/v1/models/bytedance/seedance-2.6/predictions")) {
        return Response.json({ id: "p1", status: "starting" })
      }
      if (url.endsWith("/v1/predictions/p1")) {
        polls += 1
        return Response.json(
          polls < 2
            ? { id: "p1", status: "processing" }
            : { id: "p1", output: "https://replicate.delivery/out.mp4", status: "succeeded" }
        )
      }
      if (url === "https://replicate.delivery/out.mp4") {
        return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "video/mp4" } })
      }
      return new Response("unexpected", { status: 500 })
    })

    const run = await runReplicateModel({
      endpointId: "bytedance/seedance-2.6",
      input: { prompt: "hi" },
      pollIntervalMs: 1,
      timeoutMs: 5_000,
    })
    expect([...run.bytes]).toEqual([1, 2, 3])
    expect(run.mediaType).toBe("video/mp4")
    for (const call of calls) {
      const isApi = call.url.startsWith("https://api.replicate.com/")
      expect(call.headers.authorization === "Bearer r8_secret").toBe(isApi)
    }
    expect(JSON.parse(calls[0]!.body!)).toEqual({ input: { prompt: "hi" } })
  })

  clientTest("Replicate: maps failures, cancels on abort, and rejects a missing token", async () => {
    process.env.REPLICATE_API_TOKEN = "r8_secret"
    install((url) =>
      url.includes("/predictions") && !url.includes("p2")
        ? Response.json({ id: "p2", status: "starting" })
        : Response.json({ error: "NSFW content detected", id: "p2", status: "failed" })
    )
    await expect(
      runReplicateModel({ endpointId: "a/b", input: {}, pollIntervalMs: 1, timeoutMs: 5_000 })
    ).rejects.toThrow("NSFW content detected")

    const controller = new AbortController()
    install((url) => {
      if (url.endsWith("/cancel")) return Response.json({})
      if (url.endsWith("/predictions")) return Response.json({ id: "p3", status: "starting" })
      controller.abort(new Error("stop"))
      return Response.json({ id: "p3", status: "processing" })
    })
    await expect(
      runReplicateModel({
        abortSignal: controller.signal,
        endpointId: "a/b",
        input: {},
        pollIntervalMs: 1,
        timeoutMs: 5_000,
      })
    ).rejects.toThrow("stop")
    expect(calls.some((call) => call.url.endsWith("/v1/predictions/p3/cancel"))).toBe(true)

    delete process.env.REPLICATE_API_TOKEN
    await expect(
      runReplicateModel({ endpointId: "a/b", input: {}, timeoutMs: 1 })
    ).rejects.toBeInstanceOf(ProviderApiKeyMissingError)
    await expect(
      runReplicateModel({ endpointId: "../etc/passwd", input: {}, timeoutMs: 1 })
    ).rejects.toThrow()
  })

  clientTest("Pika: submits, polls the job, downloads, and returns the job id as the draft id", async () => {
    process.env.PIKA_API_KEY = "pk_secret"
    let polls = 0
    install((url) => {
      if (url.endsWith("/v1/media/kling/kling-4.5-preview/image-to-video")) {
        return Response.json({ id: "job_9", status: "queued" })
      }
      if (url.endsWith("/v1/media/jobs/job_9")) {
        polls += 1
        return Response.json(
          polls < 2
            ? { id: "job_9", status: "running" }
            : { id: "job_9", output: { video: { url: "https://cdn.pika.art/v.mp4" } }, status: "completed" }
        )
      }
      return new Response(new Uint8Array([7, 8]), { headers: { "content-type": "video/mp4" } })
    })
    const run = await runPikaModel({
      endpointId: "kling/kling-4.5-preview/image-to-video",
      input: { image_url: "https://x/s.png", prompt: "p" },
      kind: "video",
      pollIntervalMs: 1,
      timeoutMs: 5_000,
    })
    expect(run.jobId).toBe("job_9")
    expect([...run.bytes]).toEqual([7, 8])
    for (const call of calls) {
      expect(call.headers["x-api-key"] === "pk_secret").toBe(call.url.startsWith("https://api.dev.pika.art/"))
    }
  })

  clientTest("Pika: surfaces the job error message", async () => {
    process.env.PIKA_API_KEY = "pk_secret"
    install((url) =>
      url.endsWith("/v1/media/jobs/j1")
        ? Response.json({ error: { code: "x", message: "Moderation blocked" }, id: "j1", status: "failed" })
        : Response.json({ id: "j1", status: "queued" })
    )
    await expect(
      runPikaModel({ endpointId: "a/b/c", input: {}, kind: "image", pollIntervalMs: 1, timeoutMs: 5_000 })
    ).rejects.toThrow("Moderation blocked")
  })

  clientTest("Sunra: submits, polls, fetches the result, downloads, and only sends the key to api.sunra.ai", async () => {
    process.env.SUNRA_API_KEY = "sr_secret"
    let polls = 0
    install((url) => {
      if (url === "https://api.sunra.ai/v1/queue/kling/kling-v4.5/image-to-video") {
        return Response.json({ request_id: "req_7" })
      }
      if (url === "https://api.sunra.ai/v1/queue/requests/req_7/status") {
        polls += 1
        return Response.json(
          polls < 2 ? { status: "IN_PROGRESS" } : { status: "COMPLETED", success: true }
        )
      }
      if (url === "https://api.sunra.ai/v1/queue/requests/req_7") {
        return Response.json({
          draft_task_id: "req_7",
          video: { url: "https://assets.sunra.ai/v.mp4" },
        })
      }
      if (url === "https://assets.sunra.ai/v.mp4") {
        return new Response(new Uint8Array([5, 6]), { headers: { "content-type": "video/mp4" } })
      }
      return new Response("unexpected", { status: 500 })
    })

    const run = await runSunraModel({
      endpointId: "kling/kling-v4.5/image-to-video",
      input: { image_url: "https://x/s.png" },
      kind: "video",
      pollIntervalMs: 1,
      timeoutMs: 5_000,
    })
    expect(run.requestId).toBe("req_7")
    expect(run.draftId).toBe("req_7")
    expect([...run.bytes]).toEqual([5, 6])
    for (const call of calls) {
      const isApi = call.url.startsWith("https://api.sunra.ai/")
      expect(call.headers.authorization === "Key sr_secret").toBe(isApi)
    }
  })

  clientTest("Sunra: maps request failures, cancels on abort, and rejects a missing key", async () => {
    process.env.SUNRA_API_KEY = "sr_secret"
    install((url) =>
      url.endsWith("/status")
        ? Response.json({ error: { code: "x", message: "Draft expired" }, status: "COMPLETED", success: false })
        : Response.json({ request_id: "req_9" })
    )
    await expect(
      runSunraModel({ endpointId: "a/b/c", input: {}, kind: "video", pollIntervalMs: 1, timeoutMs: 5_000 })
    ).rejects.toThrow("Draft expired")

    const controller = new AbortController()
    install((url) => {
      if (url.endsWith("/cancel")) return Response.json({})
      if (url.endsWith("/status")) {
        controller.abort(new Error("stop"))
        return Response.json({ status: "IN_PROGRESS" })
      }
      return Response.json({ request_id: "req_8" })
    })
    await expect(
      runSunraModel({
        abortSignal: controller.signal,
        endpointId: "a/b/c",
        input: {},
        kind: "video",
        pollIntervalMs: 1,
        timeoutMs: 5_000,
      })
    ).rejects.toThrow("stop")
    expect(calls.some((call) => call.url.endsWith("/v1/queue/requests/req_8/cancel"))).toBe(true)

    delete process.env.SUNRA_API_KEY
    await expect(
      runSunraModel({ endpointId: "a/b/c", input: {}, kind: "image", timeoutMs: 1 })
    ).rejects.toBeInstanceOf(ProviderApiKeyMissingError)
    await expect(
      runSunraModel({ endpointId: "../etc/passwd", input: {}, kind: "image", timeoutMs: 1 })
    ).rejects.toThrow()
  })

  clientTest("Sunra: uploads every data URI through presigned storage", async () => {
    process.env.SUNRA_API_KEY = "sr_secret"
    install((url) => {
      if (url === "https://api.sunra.ai/v1/storage/upload/initiate") {
        return Response.json({
          file_url: "https://assets.sunra.ai/f.png",
          upload_url: "https://assets.sunra.ai/upload?sig=1",
        })
      }
      if (url.startsWith("https://assets.sunra.ai/upload")) {
        return new Response(null, { status: 200 })
      }
      return new Response("unexpected", { status: 500 })
    })
    const url = await sunraAdapter.prepareInput("data:image/png;base64,AA==")
    expect(url).toBe("https://assets.sunra.ai/f.png")
    const initiate = calls.find((call) => call.url.endsWith("/v1/storage/upload/initiate"))!
    expect(JSON.parse(initiate.body!)).toEqual({ content_type: "image/png", file_name: "input.png" })
    const put = calls.find((call) => call.method === "PUT")!
    expect(put.url.startsWith("https://assets.sunra.ai/upload")).toBe(true)
    expect(put.headers["content-type"]).toBe("image/png")
    expect(put.headers.authorization).toBeUndefined()
  })

  clientTest("credentials: each provider has its own key and falApiKey keeps working", async () => {
    fs.writeFileSync(process.env.CASTING_DIRECTOR_CREDENTIALS_PATH!, JSON.stringify({ falApiKey: "saved-fal-1111" }))
    await saveProviderApiKey("replicate", "r8_token_2222")
    process.env.PIKA_API_KEY = "pika-env-3333"
    const statuses = getAllProviderKeyStatuses()
    expect(statuses.fal).toMatchObject({ available: true, maskedKey: "••••1111", source: "ui" })
    expect(statuses.replicate).toMatchObject({ available: true, maskedKey: "••••2222", source: "ui" })
    expect(statuses.pika).toMatchObject({ available: true, hasUiKey: false, source: "env" })
    expect(statuses.sunra).toMatchObject({ available: false, source: "none" })
    const stored = JSON.parse(fs.readFileSync(process.env.CASTING_DIRECTOR_CREDENTIALS_PATH!, "utf8"))
    expect(stored).toEqual({ falApiKey: "saved-fal-1111", replicateApiToken: "r8_token_2222" })
  })

  clientTest("endpoint tables cover every non-fal model they claim", async () => {
    for (const id of IMAGE_MODEL_IDS) {
      expect(Boolean(getImageModelEndpoint("pika", id))).toBe(isImageModelAvailable("pika", id))
      expect(Boolean(getImageModelEndpoint("sunra", id))).toBe(isImageModelAvailable("sunra", id))
    }
    for (const id of VIDEO_MODEL_IDS) {
      expect(Boolean(getVideoModelEndpoint("replicate", id))).toBe(isVideoModelAvailable("replicate", id))
      expect(Boolean(getVideoModelEndpoint("sunra", id))).toBe(isVideoModelAvailable("sunra", id))
    }
  })
})
