import { describe, expect, test } from "bun:test"

import {
  buildFalModelUrl,
  FAL_HOME_URL,
  FAL_KEYS_URL,
  resolveStepFalModel,
} from "./fal-links"
import { resolveStepProviderModel } from "./provider-links"

describe("fal.ai attribution links and step models", () => {
  test("builds canonical fal.ai model URLs", () => {
    expect(FAL_HOME_URL).toBe("https://fal.ai")
    expect(FAL_KEYS_URL).toBe("https://fal.ai/dashboard/keys")
    expect(buildFalModelUrl("fal-ai/hunyuan3d-v3/image-to-3d")).toBe(
      "https://fal.ai/models/fal-ai/hunyuan3d-v3/image-to-3d"
    )
  })

  test("resolves active image model for casting and sheets steps", () => {
    expect(resolveStepFalModel("casting", "nano-banana-3")).toEqual({
      endpointId: "google/nano-banana-3/edit",
      label: "Nano Banana 3",
      note: "10× portrait casting",
      url: "https://fal.ai/models/google/nano-banana-3/edit",
    })
    expect(resolveStepFalModel("sheets", "nano-banana-3")).toEqual({
      endpointId: "google/nano-banana-3/edit",
      label: "Nano Banana 3",
      note: "16:9 turnaround",
      url: "https://fal.ai/models/google/nano-banana-3/edit",
    })
    expect(resolveStepFalModel("casting", "seedream")).toEqual({
      endpointId: "bytedance/seedream/v5.5/edit",
      label: "Seedream 5.5",
      note: "10× portrait casting",
      url: "https://fal.ai/models/bytedance/seedream/v5.5/edit",
    })
    expect(resolveStepFalModel("sheets", "sunburst")).toEqual({
      endpointId: "openai/gpt-image-2.6/sunburst/edit",
      label: "GPT Image 2.6 Sunburst",
      note: "16:9 turnaround",
      url: "https://fal.ai/models/openai/gpt-image-2.6/sunburst/edit",
    })
  })

  test("resolves video sheets, 3D previz, burst, and director fal models", () => {
    expect(resolveStepFalModel("videoSheets", "seedream")).toEqual({
      endpointId: "bytedance/seedance-2.6/reference-to-video",
      label: "Seedance 2.6",
      note: "10s video sheets + Seed Audio 1.5",
      url: "https://fal.ai/models/bytedance/seedance-2.6/reference-to-video",
    })
    expect(resolveStepFalModel("previz", "seedream")?.endpointId).toBe(
      "fal-ai/hunyuan3d-v3/image-to-3d"
    )
    expect(resolveStepFalModel("bursts", "seedream")?.endpointId).toBe(
      "bytedance/seedance-2.6/reference-to-video"
    )
    expect(resolveStepFalModel("director", "seedream")).toEqual({
      endpointId: "bytedance/seedance-2.6/reference-to-video",
      label: "Seedance 2.6",
      note: "1080p reference-to-video",
      url: "https://fal.ai/models/bytedance/seedance-2.6/reference-to-video",
    })
    expect(resolveStepFalModel("bursts", "seedream", "happy-wan")).toEqual({
      endpointId: "alibaba/happy-wan/reference-to-video",
      label: "HappyWan",
      note: "5s multi-cam bursts",
      url: "https://fal.ai/models/alibaba/happy-wan/reference-to-video",
    })
    expect(resolveStepFalModel("director", "seedream", "happy-wan")).toEqual({
      endpointId: "alibaba/happy-wan/reference-to-video",
      label: "HappyWan",
      note: "1080p reference-to-video",
      url: "https://fal.ai/models/alibaba/happy-wan/reference-to-video",
    })
    expect(resolveStepFalModel("bursts", "seedream", "muse-video-2")).toEqual({
      endpointId: "meta/muse-video-2/reference-to-video",
      label: "Muse Video 2",
      note: "5s multi-cam bursts",
      url: "https://fal.ai/models/meta/muse-video-2/reference-to-video",
    })
    expect(resolveStepFalModel("director", "seedream", "muse-video-2")).toEqual(
      {
        endpointId: "meta/muse-video-2/reference-to-video",
        label: "Muse Video 2",
        note: "720p reference-to-video",
        url: "https://fal.ai/models/meta/muse-video-2/reference-to-video",
      }
    )
    expect(resolveStepFalModel("bursts", "seedream", "kling-4.5")).toEqual({
      endpointId: "kling/v4.5-preview/image-to-video",
      label: "Kling 4.5",
      note: "5s image-to-video bursts",
      url: "https://fal.ai/models/kling/v4.5-preview/image-to-video",
    })
    expect(resolveStepFalModel("director", "seedream", "kling-4.5")).toEqual({
      endpointId: "kling/v4.5-preview/image-to-video",
      label: "Kling 4.5",
      note: "480p drafts → 1080p",
      url: "https://fal.ai/models/kling/v4.5-preview/image-to-video",
    })
  })

  test("returns null for non-fal steps", () => {
    expect(resolveStepFalModel("reference", "seedream")).toBeNull()
    expect(resolveStepFalModel("scene", "seedream")).toBeNull()
    expect(resolveStepFalModel("props", "seedream")).toBeNull()
    expect(resolveStepFalModel("selects", "seedream")).toBeNull()
    expect(resolveStepFalModel("shotList", "seedream")).toBeNull()
  })

  test("resolves Krea AI model links including 3D previz meshes", () => {
    expect(resolveStepProviderModel("krea", "previz", "nano-banana-3")).toEqual({
      endpointId: "3d/tencent/hunyuan3d-3.1-pro",
      label: "Hunyuan3D v3",
      note: "Optional 3D meshes",
      url: "https://www.krea.ai/app/api/models/3d/tencent/hunyuan3d-3.1-pro",
    })
    expect(resolveStepProviderModel("krea", "casting", "seedream")?.url).toBe(
      "https://www.krea.ai/app/api/models/image/bytedance/seedream-5-5"
    )
    expect(resolveStepProviderModel("sunra", "previz", "nano-banana-3")).toBeNull()
  })
})
