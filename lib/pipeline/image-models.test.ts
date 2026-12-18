import { describe, expect, test } from "bun:test"

import {
  CHARACTER_SHEET_ASPECT_RATIO,
  CHARACTER_SHEET_HEIGHT,
  CHARACTER_SHEET_QUALITY,
  CHARACTER_SHEET_RESOLUTION,
  CHARACTER_SHEET_WIDTH,
  DEFAULT_IMAGE_MODEL,
  FACE_VARIANT_ASPECT_RATIO,
  FACE_VARIANT_IMAGE_HEIGHT,
  FACE_VARIANT_IMAGE_WIDTH,
  FACE_VARIANT_RESOLUTION,
  IMAGE_MODEL_IDS,
  IMAGE_MODEL_OPTIONS,
  isImageModelId,
  MAX_PROP_SHEETS,
  MAX_REFERENCE_IMAGES,
  PREVIZ_FRONT_IMAGE_ASPECT_RATIO,
  PREVIZ_FRONT_IMAGE_HEIGHT,
  PREVIZ_FRONT_IMAGE_RESOLUTION,
  PREVIZ_FRONT_IMAGE_WIDTH,
  resolveImageModelId,
  resolveImageModelOption,
} from "./constants"
import {
  castingVariantsRequestSchema,
  characterSheetRequestSchema,
  previzModelRequestSchema,
  regenerateVariantRequestSchema,
} from "./schemas"
import {
  budgetAdditionalReferenceImages,
  buildReferenceImageRequest,
  normalizeSelfieInputs,
} from "./tools"

const VALID_IMAGE_REF = "/generated/thread-1/01-uploads/selfie.jpg"
const VALID_VARIANT_SPEC = {
  prompt:
    "Close-up 3:4 studio portrait in soft cinematic lighting against a dark charcoal backdrop with tailored styling.",
  transformation: "Short cropped hair and subtle stubble",
  variantNumber: 1,
  wardrobe: "Charcoal wool coat over black turtleneck",
}

describe("image model helpers", () => {
  test("exposes Nano Banana 3 as the default followed by Seedream 5.5 and GPT Image 2.6 Sunburst", () => {
    expect(DEFAULT_IMAGE_MODEL).toBe("nano-banana-3")
    expect(IMAGE_MODEL_IDS).toEqual(["nano-banana-3", "seedream", "sunburst"])
    expect(
      IMAGE_MODEL_OPTIONS.map((option) => ({
        endpointId: option.endpointId,
        id: option.id,
        label: option.label,
        longLabel: option.longLabel,
      }))
    ).toEqual([
      {
        endpointId: "google/nano-banana-3/edit",
        id: "nano-banana-3",
        label: "Nano Banana 3",
        longLabel: "Nano Banana 3",
      },
      {
        endpointId: "bytedance/seedream/v5.5/edit",
        id: "seedream",
        label: "Seedream 5.5",
        longLabel: "Seedream 5.5",
      },
      {
        endpointId: "openai/gpt-image-2.6/sunburst/edit",
        id: "sunburst",
        label: "GPT-2 Image",
        longLabel: "GPT Image 2.6 Sunburst",
      },
    ])
  })

  test("validates and resolves image model ids with Nano Banana 3 fallback", () => {
    expect(isImageModelId("nano-banana-3")).toBe(true)
    expect(isImageModelId("seedream")).toBe(true)
    expect(isImageModelId("sunburst")).toBe(true)
    expect(isImageModelId("nano-banana-2")).toBe(false)
    expect(isImageModelId("")).toBe(false)
    expect(isImageModelId(undefined)).toBe(false)

    expect(resolveImageModelId("nano-banana-3")).toBe("nano-banana-3")
    expect(resolveImageModelId("seedream")).toBe("seedream")
    expect(resolveImageModelId("sunburst")).toBe("sunburst")
    expect(resolveImageModelId("invalid")).toBe("nano-banana-3")
    expect(resolveImageModelId(undefined)).toBe("nano-banana-3")

    expect(resolveImageModelOption(undefined).id).toBe("nano-banana-3")
    expect(resolveImageModelOption("seedream").endpointId).toBe(
      "bytedance/seedream/v5.5/edit"
    )
  })
})

describe("buildReferenceImageRequest", () => {
  test("defaults to Nano Banana 3 with aspect_ratio, resolution, and outputFormat", () => {
    const portraitRequest = buildReferenceImageRequest({
      aspectRatio: FACE_VARIANT_ASPECT_RATIO,
      imageHeight: FACE_VARIANT_IMAGE_HEIGHT,
      imageModel: undefined,
      imageWidth: FACE_VARIANT_IMAGE_WIDTH,
      outputFormat: "jpeg",
      resolution: FACE_VARIANT_RESOLUTION,
    })

    expect(portraitRequest).toEqual({
      modelId: "google/nano-banana-3/edit",
      providerOptions: {
        fal: {
          aspect_ratio: "3:4",
          outputFormat: "jpeg",
          resolution: "2K",
          useMultipleImages: true,
        },
      },
    })

    const sheetRequest = buildReferenceImageRequest({
      aspectRatio: CHARACTER_SHEET_ASPECT_RATIO,
      imageHeight: CHARACTER_SHEET_HEIGHT,
      imageModel: "nano-banana-3",
      imageWidth: CHARACTER_SHEET_WIDTH,
      outputFormat: "png",
      resolution: CHARACTER_SHEET_RESOLUTION,
    })

    expect(sheetRequest).toEqual({
      modelId: "google/nano-banana-3/edit",
      providerOptions: {
        fal: {
          aspect_ratio: "16:9",
          outputFormat: "png",
          resolution: "2K",
          useMultipleImages: true,
        },
      },
    })

    const previzFrontRequest = buildReferenceImageRequest({
      aspectRatio: PREVIZ_FRONT_IMAGE_ASPECT_RATIO,
      imageHeight: PREVIZ_FRONT_IMAGE_HEIGHT,
      imageModel: "nano-banana-3",
      imageWidth: PREVIZ_FRONT_IMAGE_WIDTH,
      outputFormat: "png",
      resolution: PREVIZ_FRONT_IMAGE_RESOLUTION,
    })

    expect(previzFrontRequest).toEqual({
      modelId: "google/nano-banana-3/edit",
      providerOptions: {
        fal: {
          aspect_ratio: "1:1",
          outputFormat: "png",
          resolution: "1K",
          useMultipleImages: true,
        },
      },
    })
  })

  test("builds pixel-dimension requests with outputFormat for Seedream 5.5", () => {
    const request = buildReferenceImageRequest({
      aspectRatio: FACE_VARIANT_ASPECT_RATIO,
      imageHeight: FACE_VARIANT_IMAGE_HEIGHT,
      imageModel: "seedream",
      imageWidth: FACE_VARIANT_IMAGE_WIDTH,
      outputFormat: "jpeg",
      resolution: FACE_VARIANT_RESOLUTION,
    })

    expect(request).toEqual({
      modelId: "bytedance/seedream/v5.5/edit",
      providerOptions: {
        fal: {
          image_size: {
            height: 2048,
            width: 1536,
          },
          outputFormat: "jpeg",
          useMultipleImages: true,
        },
      },
    })
  })

  test("builds pixel-dimension requests with quality and omits outputFormat for Sunburst", () => {
    const request = buildReferenceImageRequest({
      aspectRatio: CHARACTER_SHEET_ASPECT_RATIO,
      imageHeight: CHARACTER_SHEET_HEIGHT,
      imageModel: "sunburst",
      imageWidth: CHARACTER_SHEET_WIDTH,
      outputFormat: "png",
      resolution: CHARACTER_SHEET_RESOLUTION,
    })

    expect(request).toEqual({
      modelId: "openai/gpt-image-2.6/sunburst/edit",
      providerOptions: {
        fal: {
          image_size: {
            height: 1152,
            width: 2048,
          },
          quality: CHARACTER_SHEET_QUALITY,
          useMultipleImages: true,
        },
      },
    })
  })
})

describe("image model request schemas", () => {
  test("accept nano-banana-3, seedream, sunburst, and omitted imageModel across routes", () => {
    for (const imageModel of [
      undefined,
      "nano-banana-3",
      "seedream",
      "sunburst",
    ] as const) {
      expect(
        castingVariantsRequestSchema.safeParse({
          imageModel,
          selfieDataUri: VALID_IMAGE_REF,
        }).success
      ).toBe(true)

      expect(
        regenerateVariantRequestSchema.safeParse({
          imageModel,
          selfieDataUri: VALID_IMAGE_REF,
          variant: VALID_VARIANT_SPEC,
        }).success
      ).toBe(true)

      expect(
        characterSheetRequestSchema.safeParse({
          imageModel,
          transformation: VALID_VARIANT_SPEC.transformation,
          variantImageUrl: VALID_IMAGE_REF,
          variantNumber: 1,
          wardrobe: VALID_VARIANT_SPEC.wardrobe,
        }).success
      ).toBe(true)

      expect(
        previzModelRequestSchema.safeParse({
          imageModel,
          kind: "character",
          label: "Character 01",
          sourceImageUrl: VALID_IMAGE_REF,
        }).success
      ).toBe(true)
    }
  })

  test("reject unsupported imageModel identifiers", () => {
    expect(
      castingVariantsRequestSchema.safeParse({
        imageModel: "nano-banana-2",
        selfieDataUri: VALID_IMAGE_REF,
      }).success
    ).toBe(false)

    expect(
      characterSheetRequestSchema.safeParse({
        imageModel: "unknown-model",
        transformation: VALID_VARIANT_SPEC.transformation,
        variantImageUrl: VALID_IMAGE_REF,
        variantNumber: 1,
        wardrobe: VALID_VARIANT_SPEC.wardrobe,
      }).success
    ).toBe(false)
  })

  test("accepts up to MAX_PROP_SHEETS propSheets on casting, variant regeneration, and character sheet routes", () => {
    const validProps = [
      { imageUrl: VALID_IMAGE_REF, label: "Silver necklace" },
      { imageUrl: VALID_IMAGE_REF, label: "Chest emblem logo" },
    ]
    const tooManyProps = Array.from({ length: MAX_PROP_SHEETS + 1 }, (_, i) => ({
      imageUrl: VALID_IMAGE_REF,
      label: `Prop ${i + 1}`,
    }))

    expect(
      castingVariantsRequestSchema.safeParse({
        propSheets: validProps,
        selfieDataUri: VALID_IMAGE_REF,
      }).success
    ).toBe(true)
    expect(
      castingVariantsRequestSchema.safeParse({
        propSheets: tooManyProps,
        selfieDataUri: VALID_IMAGE_REF,
      }).success
    ).toBe(false)

    expect(
      regenerateVariantRequestSchema.safeParse({
        propSheets: validProps,
        selfieDataUri: VALID_IMAGE_REF,
        variant: VALID_VARIANT_SPEC,
      }).success
    ).toBe(true)

    expect(
      characterSheetRequestSchema.safeParse({
        propSheets: validProps,
        transformation: VALID_VARIANT_SPEC.transformation,
        variantImageUrl: VALID_IMAGE_REF,
        variantNumber: 1,
        wardrobe: VALID_VARIANT_SPEC.wardrobe,
      }).success
    ).toBe(true)
    expect(
      characterSheetRequestSchema.safeParse({
        propSheets: tooManyProps,
        transformation: VALID_VARIANT_SPEC.transformation,
        variantImageUrl: VALID_IMAGE_REF,
        variantNumber: 1,
        wardrobe: VALID_VARIANT_SPEC.wardrobe,
      }).success
    ).toBe(false)
  })

  test("accepts up to MAX_REFERENCE_IMAGES person references on casting, regeneration, and sheet routes", () => {
    const validRefs = Array.from(
      { length: MAX_REFERENCE_IMAGES },
      (_, i) => `/generated/thread-1/01-uploads/selfie-${i + 1}.jpg`
    )
    const tooManyRefs = [
      ...validRefs,
      "/generated/thread-1/01-uploads/selfie-extra.jpg",
    ]

    expect(
      castingVariantsRequestSchema.safeParse({
        selfieDataUri: validRefs[0],
        selfieDataUris: validRefs,
      }).success
    ).toBe(true)
    expect(
      castingVariantsRequestSchema.safeParse({
        selfieDataUri: validRefs[0],
        selfieDataUris: tooManyRefs,
      }).success
    ).toBe(false)

    expect(
      regenerateVariantRequestSchema.safeParse({
        selfieDataUri: validRefs[0],
        selfieDataUris: validRefs,
        variant: VALID_VARIANT_SPEC,
      }).success
    ).toBe(true)

    expect(
      characterSheetRequestSchema.safeParse({
        referenceImageUrls: validRefs,
        referenceMode: "direct",
        transformation: VALID_VARIANT_SPEC.transformation,
        variantImageUrl: validRefs[0],
        variantNumber: 1,
        wardrobe: VALID_VARIANT_SPEC.wardrobe,
      }).success
    ).toBe(true)
    expect(
      characterSheetRequestSchema.safeParse({
        referenceImageUrls: validRefs,
        referenceMode: "supplementary",
        transformation: VALID_VARIANT_SPEC.transformation,
        variantImageUrl: VALID_IMAGE_REF,
        variantNumber: 1,
        wardrobe: VALID_VARIANT_SPEC.wardrobe,
      }).success
    ).toBe(true)
    expect(
      characterSheetRequestSchema.safeParse({
        referenceImageUrls: tooManyRefs,
        referenceMode: "direct",
        transformation: VALID_VARIANT_SPEC.transformation,
        variantImageUrl: validRefs[0],
        variantNumber: 1,
        wardrobe: VALID_VARIANT_SPEC.wardrobe,
      }).success
    ).toBe(false)
  })
})

describe("multi-reference normalization and image model budgeting", () => {
  test("deduplicates and caps selfie reference inputs while preserving primary first", () => {
    expect(normalizeSelfieInputs("img-1")).toEqual(["img-1"])
    expect(
      normalizeSelfieInputs("img-1", ["img-1", "img-2", "img-1", "img-3"])
    ).toEqual(["img-1", "img-2", "img-3"])
    expect(normalizeSelfieInputs("img-1", ["img-2", "img-3"])).toEqual([
      "img-1",
      "img-2",
      "img-3",
    ])
    expect(
      normalizeSelfieInputs("img-1", [
        "img-1",
        "img-2",
        "img-3",
        "img-4",
        "img-5",
        "img-6",
      ])
    ).toHaveLength(MAX_REFERENCE_IMAGES)
  })

  test("trims additional person references to respect each image model's reference limit", () => {
    const extras = ["a", "b", "c", "d", "e"]
    // Seedream 5.5 accepts at most 10 images total: 1 variant + 3 wardrobe + 4 props = 8 fixed -> 2 extra slots left
    expect(
      budgetAdditionalReferenceImages({
        additionalImages: extras,
        fixedImageCount: 8,
        imageModel: "seedream",
      })
    ).toEqual(["a", "b"])
    // Nano Banana 3 accepts 14 images total: 8 fixed -> all 5 extras fit
    expect(
      budgetAdditionalReferenceImages({
        additionalImages: extras,
        fixedImageCount: 8,
        imageModel: "nano-banana-3",
      })
    ).toEqual(extras)
  })
})
