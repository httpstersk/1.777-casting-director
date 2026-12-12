import { describe, expect, test } from "bun:test"

import {
  buildFalModelUrl,
  FAL_HOME_URL,
  FAL_KEYS_URL,
  resolveStepFalModel,
} from "./fal-links"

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

  test("resolves 3D previz, burst, and director fal models", () => {
    expect(resolveStepFalModel("previz", "seedream")?.endpointId).toBe(
      "fal-ai/hunyuan3d-v3/image-to-3d"
    )
    expect(resolveStepFalModel("bursts", "seedream")?.endpointId).toBe(
      "bytedance/seedance-2.5/us/reference-to-video"
    )
    expect(resolveStepFalModel("director", "seedream")?.endpointId).toBe(
      "bytedance/seedance-2.5/us/reference-to-video"
    )
  })

  test("returns null for non-fal steps", () => {
    expect(resolveStepFalModel("reference", "seedream")).toBeNull()
    expect(resolveStepFalModel("scene", "seedream")).toBeNull()
    expect(resolveStepFalModel("props", "seedream")).toBeNull()
    expect(resolveStepFalModel("selects", "seedream")).toBeNull()
    expect(resolveStepFalModel("shotList", "seedream")).toBeNull()
  })
})
