import { queryOptions } from "@tanstack/react-query"

import type {
  BurstVideosBatchOutput,
  CharacterSheetInput,
  CharacterSheetResult,
  FaceVariantResultItem,
  FaceVariantsBatchOutput,
} from "@/lib/pipeline/types"

import { postJson } from "./http-client"
import { castingQueryKeys } from "./query-keys"

/** Request payload for Step 6 (`POST /api/burst-videos`). */
export interface FetchBurstVideosInput {
  /** Ordered character sheets (`@Image 2`, `@Image 3`, ...) for the selected cast. */
  characterSheets: readonly {
    label: string
    sheetImageUrl: string
    variantNumber: number
  }[]
  /** Optional dramatic brief or dialogue direction for the scene. */
  sceneBrief?: string
  /** Base64 data URI of the 16:9 Scene Visual Still (`@Image 1`). */
  sceneStillDataUri: string
}

/** Request payload for Step 2 (`POST /api/casting-variants`). */
export interface FetchCastingVariantsInput {
  /** Base64 data URI of the uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional creative steering notes (world, era, or tonal direction). */
  steeringNotes?: string
}

/**
 * Builds reusable TanStack Query `queryOptions` for generating or reading a
 * variant's 16:9 Three-Panel Body Composite character sheet (Step 5).
 *
 * Configured with `staleTime: Infinity` and `gcTime: Infinity` so that sheets
 * prefetched in Step 3 remain cached and deduplicated when Step 6 (`runBurstShooting`)
 * calls `queryClient.ensureQueryData(...)`.
 *
 * @param variant - Selected face variant item from Step 2.
 * @returns Strongly-typed TanStack Query options for the variant's character sheet.
 */
export function characterSheetQueryOptions(variant: FaceVariantResultItem) {
  return queryOptions({
    enabled: Boolean(variant.success && variant.imageUrl),
    gcTime: Infinity,
    queryFn: ({ signal }) =>
      fetchCharacterSheet(
        {
          label: variant.label,
          transformation: variant.transformation,
          variantImageUrl: variant.imageUrl ?? "",
          variantNumber: variant.variantNumber,
          wardrobe: variant.wardrobe,
        },
        signal
      ),
    queryKey: castingQueryKeys.characterSheet(variant.variantNumber),
    retry: 1,
    staleTime: Infinity,
  })
}

/**
 * Calls `POST /api/burst-videos` to run the Burst Shooting Director agent and
 * generate six 5-second Seedance 2.5 Draft burst videos (`Burst A`–`Burst F`).
 *
 * @param payload - Scene still data URI, resolved character sheets, and optional brief.
 * @param signal - Optional `AbortSignal`.
 * @returns Complete burst video batch output.
 */
export function fetchBurstVideos(
  payload: FetchBurstVideosInput,
  signal?: AbortSignal
): Promise<BurstVideosBatchOutput> {
  return postJson<FetchBurstVideosInput, BurstVideosBatchOutput>(
    "/api/burst-videos",
    payload,
    "Burst Shooting Director failed",
    signal
  )
}

/**
 * Calls `POST /api/casting-variants` to run the Face Variation Casting Director
 * agent and generate 10 Nano Banana Pro character variants.
 *
 * @param payload - Selfie data URI and optional steering notes.
 * @param signal - Optional `AbortSignal`.
 * @returns Complete face variants batch output.
 */
export function fetchCastingVariants(
  payload: FetchCastingVariantsInput,
  signal?: AbortSignal
): Promise<FaceVariantsBatchOutput> {
  return postJson<FetchCastingVariantsInput, FaceVariantsBatchOutput>(
    "/api/casting-variants",
    payload,
    "Casting Director failed",
    signal
  )
}

/**
 * Calls `POST /api/character-sheets` to generate a 16:9 Three-Panel Body Composite
 * character sheet using GPT Image 2.5 Sunburst (`openai/gpt-image-2.5/sunburst/edit`).
 *
 * @param payload - Selected variant portrait URL and metadata.
 * @param signal - Optional `AbortSignal`.
 * @returns Generated character sheet result.
 */
export function fetchCharacterSheet(
  payload: CharacterSheetInput,
  signal?: AbortSignal
): Promise<CharacterSheetResult> {
  return postJson<CharacterSheetInput, CharacterSheetResult>(
    "/api/character-sheets",
    payload,
    "Character sheet failed",
    signal
  )
}
