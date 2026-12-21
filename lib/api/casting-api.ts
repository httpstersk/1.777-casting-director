import { queryOptions } from "@tanstack/react-query"
import { getDefaultStore } from "jotai"

import {
  activeThreadIdAtom,
  agentProviderAtom,
  effectiveImageModelAtom,
  effectiveVideoModelAtom,
  facialWireframeAtom,
  mediaProviderAtom,
  propSheetsAtom,
  sceneImagesAtom,
  sceneStillImageAtom,
  sceneStyleBlendAtom,
  sheetInheritSceneLightingAtom,
  threadsListAtom,
} from "@/lib/atoms"
import type { ProviderBalance } from "@/lib/pipeline/providers/balance"
import type { MediaProviderId } from "@/lib/pipeline/providers/provider-ids"
import { beginThreadJob } from "@/lib/runs/live-runs"
import type {
  AgentProviderId,
  BurstVideoResolution,
  CastingVividness,
  CATEGORY_SUBDIRECTORY_MAP,
  DirectorDraftModelId,
  DirectorTechniqueId,
  GeneratedMediaCategory,
  ImageModelId,
  VideoModelId,
} from "@/lib/pipeline/constants"
import type {
  BurstStreamEvent,
  CastingStreamEvent,
  DirectorChatStreamEvent,
  DirectorStreamEvent,
  VideoSheetStreamEvent,
  VoiceDesignStreamEvent,
} from "@/lib/pipeline/events"
import type { DirectorChatHistoryMessage } from "@/lib/pipeline/director-chat"
import type { DirectorChatTakeContext } from "@/lib/pipeline/prompts"
import type {
  BurstCharacterSheetRef,
  BurstFrameSet,
  BurstId,
  BurstPropSheetRef,
  BurstVideoInputItem,
  BurstVideoResultItem,
  CharacterSheetInput,
  CharacterSheetReferenceMode,
  CharacterSheetResult,
  DirectorCameraReport,
  DirectorFrameRef,
  DirectorVariationNumber,
  DirectorVideoInputItem,
  DirectorVideoResultItem,
  FaceVariantInputItem,
  FaceVariantResultItem,
  PrevizLayout,
  PrevizLayoutSubject,
  PropSheetRef,
  SceneCameraReport,
  SceneMoodBoardReport,
  ShotListDraft,
  ShotListItem,
  VoiceDesignOption,
  VoiceDesignOptionInput,
} from "@/lib/pipeline/types"
import {
  deleteJson,
  getJson,
  patchJson,
  postJson,
  postNdjsonStream,
  putJson,
} from "./http-client"
import { castingQueryKeys } from "./query-keys"

/**
 * A character sheet as an Epic Director request carries it. `voiceAudioUrl`
 * is a required key (its value may be `undefined`) so a call site cannot
 * forget to attach the character's current voice; build the list with
 * `withCastVoices`.
 */
export type DirectorCastRequestRef = BurstCharacterSheetRef & {
  signatureNotes?: string
  videoSheetUrl?: string
  voiceAccent?: string
  voiceAudioUrl: string | undefined
}

/** Request payload for Step 7 (`POST /api/burst-videos`). */
export interface FetchBurstVideosInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  /** Selected burst method identifiers (`A`–`G`) to shoot. */
  burstIds?: readonly BurstId[]
  /** Optional Camera Report look line used for Burst G VISUAL STYLE & FINISH when no mood board style blend is set. */
  cameraLookLine?: string
  /** Ordered character sheets (`@Image 2`, `@Image 3`, ... or `@Image1..` in Burst G) for the selected cast. */
  characterSheets: readonly BurstCharacterSheetRef[]
  /** Previz blocking frame, referenced after the prop sheets. */
  previzImage?: string
  /** Optional included prop sheets, referenced after the character sheets. */
  propSheets?: readonly BurstPropSheetRef[]
  /** Output resolution for generated burst clips (`480p`, `720p`, `1080p`, or `4k`). */
  resolution?: BurstVideoResolution
  /** Optional dramatic brief, storyline, or full verbatim screenplay scene for Burst G. */
  sceneBrief?: string
  /** Optional user look note (up to 600 chars) injected as DIRECTOR NOTES in Burst G Scene Digest. */
  sceneDirectorNotes?: string
  /** Optional base64 data URI or local `/generated/...` path of the primary 16:9 Scene Visual Still. Required for A–F; optional for G only. */
  sceneStillDataUri?: string
  /** Optional ordered scene references (`1` still or `2`–`6` mood board refs; index `0` is primary). */
  sceneStillDataUris?: readonly string[]
  /** Optional AI-synthesized or user-edited blended visual style brief for Mood Board mode. */
  sceneStyleBlend?: string
  /** Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping. */
  threadId?: string
  /** Video model override. Defaults to the global top-bar selection. */
  videoModel?: VideoModelId
}

/** Request payload for Step 10 (`POST /api/director-videos`). */
export interface FetchDirectorVideosInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  /** Optional concept brief for the Epic Director. */
  brief?: string
  /** Optional Camera Report read from the scene still, possibly edited by the user. */
  cameraReport?: DirectorCameraReport
  /** Ordered character sheets (`@Image 1..N`) for the selected cast, each with its current voice. */
  characterSheets: readonly DirectorCastRequestRef[]
  /** Optional explicit prompting technique override (`scene-director-seedance` or `scene-director-muse`). */
  directorTechnique?: DirectorTechniqueId
  /** Setpiece duration in seconds (`15`, `20`, or `30`). */
  durationSeconds: number
  /** Ordered selected stills (`@Image N+1..`). */
  frames: readonly DirectorFrameRef[]
  /** Save the JSON + TXT prompts without rendering videos. */
  promptsOnly?: boolean
  /** Optional shot list that drives the multi-shot cut (V2) only. */
  shotList?: readonly Omit<ShotListItem, "id">[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video model override. Defaults to the global top-bar selection. */
  videoModel?: VideoModelId
}

/** Request payload for talking with the Epic Director about the drafts (`POST /api/director-chat`). */
export interface FetchDirectorChatInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  /** Optional concept brief the drafts were directed from. */
  brief?: string
  /** Optional Camera Report read from the scene still. */
  cameraReport?: DirectorCameraReport
  /** Ordered character sheets (`@Image 1..N`) of the original run, each with its current voice. */
  characterSheets: readonly DirectorCastRequestRef[]
  /** Optional explicit prompting technique override (`scene-director-seedance` or `scene-director-muse`). */
  directorTechnique?: DirectorTechniqueId
  /** Setpiece duration in seconds. */
  durationSeconds: number
  /** Ordered selected stills (`@Image N+1..`) of the original run. */
  frames: readonly DirectorFrameRef[]
  /** Conversation so far, ending with the user's newest message. */
  messages: readonly DirectorChatHistoryMessage[]
  /** Every take so far, original run first. */
  takes: readonly DirectorChatTakeContext[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video model the drafts render on. Defaults to the global top-bar selection. */
  videoModel?: VideoModelId
}

/** Request payload for reading the scene still's camera details or mood board style blend (`POST /api/scene-camera-report`). */
export interface FetchSceneCameraReportInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  /** Base64 data URI or local `/generated/...` path of the primary uploaded Scene Visual Still. */
  sceneStillDataUri: string
  /** Optional ordered scene references (`2`–`6` images triggers Mood Board Visual Style Analyst). */
  sceneStillDataUris?: readonly string[]
}

/** Discriminated response returned by `POST /api/scene-camera-report`. */
export type SceneCameraReportResponse =
  | { mode: "mood-board"; report: SceneMoodBoardReport }
  | { mode: "single"; report: SceneCameraReport }

/** Request payload for analyzing uploaded wardrobe photo(s) (`POST /api/wardrobe-description`). */
export interface FetchWardrobeDescriptionInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  /** Ordered wardrobe reference image data URIs or `/generated/...` paths. */
  wardrobeImages: readonly string[]
}

/** Request payload for laying out the previz world (`POST /api/previz-layout`). */
export interface FetchPrevizLayoutInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  sceneBrief?: string
  /** Base64 data URI or local `/generated/...` path of the primary Scene Visual Still. */
  sceneStillDataUri: string
  /** Optional ordered mood board references (`2`–`6` images) when Step 06 is in mood board mode. */
  sceneStillDataUris?: readonly string[]
  /** Optional blended visual style description synthesized from a multi-image mood board. */
  sceneStyleBlend?: string
  subjects: readonly PrevizLayoutSubject[]
}

/** Request payload for building one previz mesh (`POST /api/previz-models`). */
export interface FetchPrevizModelInput {
  /** Provider override. Defaults to the top-bar selection. */
  mediaProvider?: MediaProviderId
  imageModel?: ImageModelId
  kind: "character" | "prop"
  label: string
  sourceImageUrl: string
  threadId?: string
}

/** Request payload for drafting the shot list (`POST /api/shot-list`). */
export interface FetchShotListInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  /** Slot mode: one entry per frame; the planner writes one shot per slot. */
  slots?: readonly {
    durationSeconds: number
    locked?: { action: string; camera: string; dialogue: string }
  }[]
  /** Ordered character sheets (`@Image 1..N`) for the selected cast. */
  characterSheets: readonly BurstCharacterSheetRef[]
  /** Target total duration of the shots in seconds. */
  durationSeconds: number
  /** Ordered selected stills (`@Image N+1..`). */
  frames: readonly DirectorFrameRef[]
}

/** Request payload for regenerating a single Director draft (`PUT /api/director-videos`). */
export interface RegenerateDirectorVideoInput {
  /** Provider override. Defaults to the top-bar selection. */
  mediaProvider?: MediaProviderId
  /** Ordered character sheets (`@Image 1..N`), each with its current voice. */
  characterSheets: readonly DirectorCastRequestRef[]
  /** Setpiece duration in seconds. */
  durationSeconds: number
  /** Ordered selected stills used by the original run. */
  frames: readonly DirectorFrameRef[]
  /** Save a replacement prompt export without rendering a video. */
  promptsOnly?: boolean
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Stored variation specification to re-run on the selected video model. */
  video: DirectorVideoInputItem
  /** Video model override. Defaults to the global top-bar selection. */
  videoModel?: VideoModelId
}

/** Request payload for completing a 480p burst draft at 1080p (`POST /api/burst-videos/upscale`). */
export interface FetchBurstVideoUpscaleInput {
  /** Burst identifier (`A`–`F`) being completed. */
  burstId: BurstId
  /** fal.ai `draft_id` captured when the 480p burst draft was rendered. */
  draftId: string
  /** fal.ai endpoint that rendered the burst draft. */
  draftModelId: DirectorDraftModelId
  /** Optional thread identifier for folder scoping. */
  threadId?: string
}

/** Request payload for completing a Director draft at 1080p (`POST /api/director-videos/upscale`). */
export interface FetchDirectorVideoUpscaleInput {
  /** fal.ai `draft_id` captured when the draft was rendered. */
  draftId: string
  /** fal.ai endpoint that rendered the draft. */
  draftModelId: DirectorDraftModelId
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Slot (`1`–`3`) of the draft being completed. */
  variationNumber: DirectorVariationNumber
}

/** Payload returned by `GET /api/agent-provider`. */
export interface AgentProviderStatus {
  codex: {
    available: boolean
    configuredModel?: string
    defaultModel?: string
    planType?: string
    reason?: string
  }
  defaultProvider: AgentProviderId
  openai: {
    available: boolean
    model: string
  }
}

/**
 * Reads the client's explicit studio agent provider selection (top-bar switch),
 * or `undefined` when no override is stored so the server default applies.
 */
function currentAgentProvider(): AgentProviderId | undefined {
  return getDefaultStore().get(agentProviderAtom) ?? undefined
}

function withAgentProvider<
  TPayload extends { agentProvider?: AgentProviderId },
>(payload: TPayload): TPayload {
  const provider = payload.agentProvider ?? currentAgentProvider()
  return provider ? { ...payload, agentProvider: provider } : payload
}

/**
 * Fetches which studio agent providers are ready on the local server
 * (`GET /api/agent-provider`).
 */
export function fetchAgentProviderStatus(
  signal?: AbortSignal
): Promise<AgentProviderStatus> {
  return getJson<AgentProviderStatus>(
    "/api/agent-provider",
    "Failed to check agent provider status",
    signal
  )
}

/**
 * Reusable TanStack Query `queryOptions` for probing `GET /api/agent-provider`.
 */
export function agentProviderQueryOptions() {
  return queryOptions({
    queryFn: ({ signal }) => fetchAgentProviderStatus(signal),
    queryKey: castingQueryKeys.agentProvider,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 30_000,
  })
}

/** Safe, non-secret status of one provider's key, returned by `/api/provider-keys`. */
export interface ProviderKeyStatus {
  available: boolean
  hasEnvKey: boolean
  hasUiKey: boolean
  maskedKey?: string
  source: "env" | "none" | "ui"
}

/** Key status for every media provider. */
export type ProviderKeyStatuses = Record<MediaProviderId, ProviderKeyStatus>

/** Fetches the key status of every media provider (`GET /api/provider-keys`). */
export function fetchProviderKeyStatuses(
  signal?: AbortSignal
): Promise<ProviderKeyStatuses> {
  return getJson<ProviderKeyStatuses>(
    "/api/provider-keys",
    "Failed to check provider API key status",
    signal
  )
}

/** Reusable TanStack Query `queryOptions` for probing `GET /api/provider-keys`. */
export function providerKeysQueryOptions() {
  return queryOptions({
    queryFn: ({ signal }) => fetchProviderKeyStatuses(signal),
    queryKey: castingQueryKeys.providerKeys,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 30_000,
  })
}

/** Remaining credits per provider, as returned by `/api/provider-balances`. */
export type ProviderBalances = Record<MediaProviderId, ProviderBalance>

/** Fetches the remaining credits of every media provider (`GET /api/provider-balances`). */
export function fetchProviderBalances(
  signal?: AbortSignal
): Promise<ProviderBalances> {
  return getJson<ProviderBalances>(
    "/api/provider-balances",
    "Failed to check provider balances",
    signal
  )
}

/** Balances change as you generate, so they go stale after a minute instead of never. */
export function providerBalancesQueryOptions() {
  return queryOptions({
    queryFn: ({ signal }) => fetchProviderBalances(signal),
    queryKey: castingQueryKeys.providerBalances,
    // The app turns focus refetching off globally; this read is cheap and catches top-ups made elsewhere.
    refetchOnWindowFocus: true,
    retry: false,
    staleTime: 60_000,
  })
}

/** Saves a local key for one provider on the server (`PUT /api/provider-keys`). */
export function saveProviderApiKey(
  provider: MediaProviderId,
  apiKey: string,
  signal?: AbortSignal
): Promise<ProviderKeyStatus> {
  return putJson<
    { apiKey: string; provider: MediaProviderId },
    ProviderKeyStatus
  >(
    "/api/provider-keys",
    { apiKey, provider },
    "Failed to save API key",
    signal
  )
}

/** Removes a provider's UI-saved key (`DELETE /api/provider-keys`). */
export function clearProviderApiKey(
  provider: MediaProviderId,
  signal?: AbortSignal
): Promise<ProviderKeyStatus> {
  return deleteJson<{ provider: MediaProviderId }, ProviderKeyStatus>(
    "/api/provider-keys",
    { provider },
    "Failed to remove API key",
    signal
  )
}

/** Reads the globally selected media provider at request time (top-bar switch). */
function currentMediaProvider(): MediaProviderId {
  return getDefaultStore().get(mediaProviderAtom)
}

/** Reads the globally selected image model at request time (top-right switch). */
function currentImageModel(): ImageModelId {
  return getDefaultStore().get(effectiveImageModelAtom)
}

/** Reads the globally selected video model at request time (top-right switch). */
function currentVideoModel(): VideoModelId {
  return getDefaultStore().get(effectiveVideoModelAtom)
}

/** Reads the Sheets wireframe switch at request time. */
function currentFacialWireframe(): boolean {
  return getDefaultStore().get(facialWireframeAtom)
}

/**
 * Reads the uploaded scene still URL for lighting inheritance when the Sheets
 * "Scene lighting" switch is enabled for `threadId` (or the active thread).
 */
function currentSceneLightingImageUrl(threadId?: string): string | undefined {
  const store = getDefaultStore()
  if (!threadId || store.get(activeThreadIdAtom) === threadId) {
    if (!store.get(sheetInheritSceneLightingAtom)) return undefined
    return store.get(sceneStillImageAtom) ?? undefined
  }
  const thread = store.get(threadsListAtom).find((item) => item.id === threadId)
  if (!thread?.sheetInheritSceneLighting) return undefined
  return thread.sceneStillImage ?? undefined
}

/**
 * Reads the mood board's blended style note when "Scene lighting" is enabled
 * and Step 06 holds 2+ mood board images for `threadId`.
 */
function currentSceneLightingStyleNote(threadId?: string): string | undefined {
  const store = getDefaultStore()
  if (!threadId || store.get(activeThreadIdAtom) === threadId) {
    if (!store.get(sheetInheritSceneLightingAtom)) return undefined
    if (store.get(sceneImagesAtom).length < 2) return undefined
    return store.get(sceneStyleBlendAtom).trim() || undefined
  }
  const thread = store.get(threadsListAtom).find((item) => item.id === threadId)
  if (!thread?.sheetInheritSceneLighting) return undefined
  if ((thread.sceneImages?.length ?? 0) < 2) return undefined
  return thread.sceneStyleBlend?.trim() || undefined
}

/**
 * Reads the currently included character prop sheets from Step 02 · Props for
 * `threadId` (or the active thread) so newly generated or regenerated sheets
 * always include attached character props, even after a thread switch.
 */
function currentIncludedPropSheets(threadId?: string): PropSheetRef[] {
  const store = getDefaultStore()
  const sheets =
    !threadId || store.get(activeThreadIdAtom) === threadId
      ? store.get(propSheetsAtom)
      : (store.get(threadsListAtom).find((item) => item.id === threadId)
          ?.propSheets ?? [])

  return sheets
    .filter((prop) => prop.isIncluded)
    .map((prop) => ({
      imageUrl: prop.imageUrl,
      label: prop.label.trim() || "Prop",
    }))
}

/** Request payload for Step 03 (`POST /api/casting-variants`). */
export interface FetchCastingVariantsInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  /** Image model override. Defaults to the global top-bar selection. */
  imageModel?: ImageModelId
  /** Optional attached character prop references (logos on clothing, jewelry, signature objects). */
  propSheets?: readonly PropSheetRef[]
  /** Base64 data URI or local `/generated/...` path of the primary uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional ordered data URIs or `/generated/...` paths of all uploaded reference photos of the same person (`Image 1..R`). */
  selfieDataUris?: readonly string[]
  /** Optional creative steering notes (world, era, or tonal direction). */
  steeringNotes?: string
  /** Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping. */
  threadId?: string
  /** Vividness / avant-gardeness tier controlling facial features, styling, and wardrobe. */
  vividness?: CastingVividness
  /** Optional clothing/wardrobe reference image URLs or data URIs (`Image R+1..`). */
  wardrobeImages?: readonly string[]
  /** Optional text notes describing the wardrobe all cast variants should wear. */
  wardrobeNotes?: string
}

/** Request payload for regenerating a single face variant (`PUT /api/casting-variants`). */
export interface RegenerateCastingVariantInput {
  /** Provider override. Defaults to the top-bar selection. */
  mediaProvider?: MediaProviderId
  /** Image model override. Defaults to the global top-bar selection. */
  imageModel?: ImageModelId
  /** Optional attached character prop references used for this run. */
  propSheets?: readonly PropSheetRef[]
  /** Base64 data URI or local `/generated/...` path of the primary uploaded user selfie (`Image 1`). */
  selfieDataUri: string
  /** Optional ordered data URIs or `/generated/...` paths of all uploaded reference photos of the same person (`Image 1..R`). */
  selfieDataUris?: readonly string[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Stored variant specification to re-run on the selected image model. */
  variant: FaceVariantInputItem
  /** Optional clothing/wardrobe reference image URLs or data URIs used for this run. */
  wardrobeImages?: readonly string[]
}

/** Request payload for regenerating a single burst clip (`PUT /api/burst-videos`). */
export interface RegenerateBurstVideoInput {
  /** Provider override. Defaults to the top-bar selection. */
  mediaProvider?: MediaProviderId
  /** Stored burst specification to re-run on the selected video model. */
  burst: BurstVideoInputItem
  /** Ordered character sheets (`@Image 2..N`). */
  characterSheets: readonly BurstCharacterSheetRef[]
  /** Previz blocking frame used by the original run. */
  previzImage?: string
  /** Prop sheets used by the original run, referenced after the character sheets. */
  propSheets?: readonly BurstPropSheetRef[]
  /** Output resolution for the regenerated clip (`480p`, `720p`, `1080p`, or `4k`). */
  resolution?: BurstVideoResolution
  /** Optional base64 data URI or local `/generated/...` path of the primary 16:9 Scene Visual Still. Required for A–F; optional for G. */
  sceneStillDataUri?: string
  /** Optional ordered scene references used by the original run (`@Image 1..M`). */
  sceneStillDataUris?: readonly string[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Video model override. Defaults to the global top-bar selection. */
  videoModel?: VideoModelId
}

/** Request payload for picking a burst clip's selects (`POST /api/burst-frames`). */
export interface SelectBurstFramesInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  /** Burst specification the clip was generated from. */
  burst: BurstVideoInputItem
  /** Character sheets used to judge whether frames are on-model. */
  characterSheets: readonly BurstCharacterSheetRef[]
  /** Optional thread identifier for folder scoping. */
  threadId?: string
  /** Local `/generated/...` path of the burst MP4. */
  videoUrl: string
}

/** Request payload for persisting uploaded reference media (`POST /api/media`). */
export interface PersistUploadedMediaInput {
  /** Subdirectory under `public/generated/<threadId>/`. Defaults to `"01-uploads"`. */
  category?: GeneratedMediaCategory | keyof typeof CATEGORY_SUBDIRECTORY_MAP
  /** Base64 `data:` URI of the uploaded file. */
  dataUri: string
  /** Descriptive filename prefix. */
  prefix?: string
  /** Optional thread identifier (e.g. YYYY-MM-DD-timestamp) for folder scoping. */
  threadId?: string
}

/**
 * Builds reusable TanStack Query `queryOptions` for generating or reading a
 * variant's 16:9 Three-Panel Body Composite character sheet (Step 3), scoped to `threadId`.
 *
 * Configured with `staleTime: Infinity` and `gcTime: Infinity` so that sheets
 * prefetched when a variant is selected or hydrated from IndexedDB remain cached
 * and deduplicated when Step 5 (`runBurstShooting`) calls `queryClient.ensureQueryData(...)`.
 *
 * @param threadId - Active generation thread ID.
 * @param variant - Selected face variant item from Step 2.
 * @param initialSheet - Optional previously persisted character sheet from IndexedDB.
 * @param onSheetResolved - Optional callback invoked when a sheet finishes generating.
 * @returns Strongly-typed TanStack Query options for the variant's character sheet.
 */
/** Multi-angle subject reference configuration forwarded to character sheet generation. */
export interface CharacterSheetReferenceImagesOption {
  /** Whether the reference images are co-equal direct photos or supplementary angles behind a casting variant. */
  mode: CharacterSheetReferenceMode
  /** Ordered reference portrait URLs or data URIs of the same person. */
  urls: readonly string[]
}

/** Creates a short, stable identity for the actual inputs used to generate a sheet. */
function characterSheetInputKey(input: unknown): string {
  const value = JSON.stringify(input)
  let hash = 2_166_136_261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16_777_619)
  }
  return `${value.length}-${(hash >>> 0).toString(36)}`
}

export function characterSheetQueryOptions(
  threadId: string,
  variant: FaceVariantResultItem,
  initialSheet?: CharacterSheetResult,
  onSheetResolved?: (
    sheet: CharacterSheetResult,
    queryKey: ReturnType<typeof castingQueryKeys.characterSheet>
  ) => void,
  wardrobeImageUrls?: readonly string[],
  referenceImages?: CharacterSheetReferenceImagesOption,
  generationAttempt = 0
) {
  const normalizedWardrobeImages =
    wardrobeImageUrls && wardrobeImageUrls.length > 0
      ? [...wardrobeImageUrls]
      : undefined
  const normalizedReferenceImages =
    referenceImages && referenceImages.urls.length > 0
      ? {
          referenceImageUrls: [...referenceImages.urls],
          referenceMode: referenceImages.mode,
        }
      : undefined
  const sceneLightingImageUrl = currentSceneLightingImageUrl(threadId)
  const sceneLightingStyleNote = currentSceneLightingStyleNote(threadId)
  const includedPropSheets = currentIncludedPropSheets(threadId)
  const queryKey = castingQueryKeys.characterSheet(
    threadId,
    variant.variantNumber,
    `${characterSheetInputKey({
      facialWireframe: currentFacialWireframe(),
      imageModel: currentImageModel(),
      mediaProvider: currentMediaProvider(),
      propSheets: includedPropSheets.length > 0 ? includedPropSheets : undefined,
      referenceImages: normalizedReferenceImages,
      sceneLightingImageUrl,
      sceneLightingStyleNote,
      variant: {
        imageUrl: variant.imageUrl,
        transformation: variant.transformation,
        wardrobe: variant.wardrobe,
      },
      wardrobeImageUrls: normalizedWardrobeImages,
    })}:${generationAttempt}`
  )
  return queryOptions({
    enabled: Boolean(variant.status === "ready" && variant.imageUrl),
    gcTime: Infinity,
    initialData: initialSheet,
    // The abort signal is deliberately not consumed: TanStack cancels a
    // consumed fetch when its last observer unmounts, which would kill sheet
    // generation on every thread switch. Explicit cancels (portrait swapped,
    // thread deleted or reset) still revert the cached result.
    queryFn: async () => {
      const endJob = beginThreadJob(threadId)
      try {
        const result = await fetchCharacterSheet({
          label: variant.label,
          ...normalizedReferenceImages,
          threadId,
          transformation: variant.transformation,
          variantImageUrl: variant.imageUrl ?? "",
          variantNumber: variant.variantNumber,
          wardrobe: variant.wardrobe,
          wardrobeImageUrls: normalizedWardrobeImages,
        })
        onSheetResolved?.(result, queryKey)
        return result
      } finally {
        endJob()
      }
    },
    queryKey,
    retry: false,
    staleTime: Infinity,
  })
}

/**
 * Calls `DELETE /api/media` to remove orphaned `/generated/...` files from the
 * local filesystem when a thread is deleted.
 */
export async function deleteUploadedAndGeneratedMedia(
  urls: readonly string[]
): Promise<{ deletedCount: number }> {
  if (urls.length === 0) {
    return { deletedCount: 0 }
  }

  return deleteJson<{ urls: readonly string[] }, { deletedCount: number }>(
    "/api/media",
    { urls },
    "Failed to delete media files"
  )
}

/**
 * Calls `PATCH /api/media` to rename a thread's `public/generated/<threadId>/`
 * folder when a legacy thread is migrated to a readable identifier.
 */
export function renameThreadMediaFolder(payload: {
  fromThreadId: string
  toThreadId: string
}): Promise<{ renamed: boolean }> {
  return patchJson<
    { fromThreadId: string; toThreadId: string },
    { renamed: boolean }
  >("/api/media", payload, "Failed to rename thread media folder")
}

/**
 * Streams NDJSON events from `POST /api/burst-videos` as the Burst Shooting Director
 * agent stages and generates the requested 5-second burst videos (`Burst A`–`Burst F`).
 *
 * @param payload - Scene still URL/data URI, resolved character sheets, and optional brief.
 * @param onEvent - Callback invoked for each streamed `BurstStreamEvent`.
 * @param signal - Optional `AbortSignal`.
 */
export function streamBurstVideos(
  payload: FetchBurstVideosInput,
  onEvent: (event: BurstStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  return postNdjsonStream<FetchBurstVideosInput, BurstStreamEvent>(
    "/api/burst-videos",
    withAgentProvider({
      videoModel: currentVideoModel(),
      mediaProvider: currentMediaProvider(),
      ...payload,
    }),
    "Burst Shooting Director failed",
    onEvent,
    signal
  )
}

/**
 * Streams NDJSON events from `POST /api/director-videos` as the Epic Director
 * agent writes a continuous shot and a multi-shot cut and renders them on the selected video model.
 *
 * @param payload - Resolved character sheets, selected stills, duration, and optional brief.
 * @param onEvent - Callback invoked for each streamed `DirectorStreamEvent`.
 * @param signal - Optional `AbortSignal`.
 */
export function streamDirectorVideos(
  payload: FetchDirectorVideosInput,
  onEvent: (event: DirectorStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  return postNdjsonStream<FetchDirectorVideosInput, DirectorStreamEvent>(
    "/api/director-videos",
    withAgentProvider({
      videoModel: currentVideoModel(),
      mediaProvider: currentMediaProvider(),
      ...payload,
    }),
    "Epic Director failed",
    onEvent,
    signal
  )
}

/**
 * Streams NDJSON events from `POST /api/director-chat` as the Epic Director
 * answers the user about the drafts and, when asked, proposes a revision.
 *
 * @param payload - Conversation, takes so far, and the original run's references.
 * @param onEvent - Callback invoked for each streamed `DirectorChatStreamEvent`.
 * @param signal - Optional `AbortSignal` that stops the reply.
 */
export function streamDirectorChat(
  payload: FetchDirectorChatInput,
  onEvent: (event: DirectorChatStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  return postNdjsonStream<FetchDirectorChatInput, DirectorChatStreamEvent>(
    "/api/director-chat",
    withAgentProvider(payload),
    "Epic Director chat failed",
    onEvent,
    signal
  )
}

/**
 * Calls `POST /api/scene-camera-report` to have the Scene Camera Analyst (1 image)
 * or Scene Mood Board Analyst (2+ images) analyse the uploaded scene reference(s).
 */
export async function fetchSceneCameraReport(
  payload: FetchSceneCameraReportInput,
  signal?: AbortSignal
): Promise<SceneCameraReportResponse> {
  const response = await postJson<
    FetchSceneCameraReportInput,
    SceneCameraReportResponse | { report: SceneCameraReport }
  >(
    "/api/scene-camera-report",
    withAgentProvider(payload),
    "Scene style & camera analysis failed",
    signal
  )
  if ("mode" in response) {
    return response
  }
  return { mode: "single", report: response.report }
}

/**
 * Calls `POST /api/wardrobe-description` to analyze uploaded wardrobe image(s)
 * into a concise outfit description for prefilling the Step 01 wardrobe input.
 */
export async function fetchWardrobeDescription(
  payload: FetchWardrobeDescriptionInput,
  signal?: AbortSignal
): Promise<string> {
  const { description } = await postJson<
    FetchWardrobeDescriptionInput,
    { description: string }
  >(
    "/api/wardrobe-description",
    withAgentProvider(payload),
    "Wardrobe analysis failed",
    signal
  )
  return description
}

/** Calls `POST /api/previz-layout` to have the Previz Layout Artist block the scene. */
export async function fetchPrevizLayout(
  payload: FetchPrevizLayoutInput,
  signal?: AbortSignal
): Promise<PrevizLayout> {
  const { layout } = await postJson<
    FetchPrevizLayoutInput,
    { layout: PrevizLayout }
  >(
    "/api/previz-layout",
    withAgentProvider(payload),
    "Previz layout failed",
    signal
  )
  return layout
}

/** Calls `POST /api/previz-models` to build one character or prop mesh; resolves to its GLB URL. */
export async function fetchPrevizModel(
  payload: FetchPrevizModelInput,
  signal?: AbortSignal
): Promise<string> {
  const { modelUrl } = await postJson<
    FetchPrevizModelInput,
    { modelUrl: string }
  >(
    "/api/previz-models",
    {
      imageModel: currentImageModel(),
      mediaProvider: currentMediaProvider(),
      ...payload,
    },
    "Previz model build failed",
    signal
  )
  return modelUrl
}

/**
 * Calls `POST /api/shot-list` to have the Shot List Planner draft 3 to 5 shots
 * from the selected stills, the cast, and the brief.
 *
 * @returns The drafted shots, each with a fresh id.
 */
export async function fetchShotList(
  payload: FetchShotListInput,
  signal?: AbortSignal
): Promise<ShotListDraft> {
  const { shotList } = await postJson<
    FetchShotListInput,
    { shotList: ShotListDraft }
  >(
    "/api/shot-list",
    withAgentProvider(payload),
    "Shot list drafting failed",
    signal
  )
  return shotList
}

/**
 * Calls `PUT /api/director-videos` to regenerate a single draft from its stored prompt.
 */
export function regenerateDirectorVideo(
  payload: RegenerateDirectorVideoInput,
  signal?: AbortSignal
): Promise<DirectorVideoResultItem> {
  return putJson<RegenerateDirectorVideoInput, DirectorVideoResultItem>(
    "/api/director-videos",
    {
      videoModel: currentVideoModel(),
      mediaProvider: currentMediaProvider(),
      ...payload,
    },
    "Director video regeneration failed",
    signal
  )
}

/**
 * Calls `POST /api/burst-videos/upscale` to complete a 480p burst draft at 1080p.
 *
 * @returns The local `/generated/...` URL of the persisted 1080p video.
 */
export function fetchBurstVideoUpscale(
  payload: FetchBurstVideoUpscaleInput,
  signal?: AbortSignal
): Promise<{ videoUrl: string }> {
  return postJson<FetchBurstVideoUpscaleInput, { videoUrl: string }>(
    "/api/burst-videos/upscale",
    payload,
    "Burst 1080p upscale failed",
    signal
  )
}

/**
 * Calls `POST /api/director-videos/upscale` to complete a Director draft at 1080p.
 *
 * @returns The local `/generated/...` URL of the persisted 1080p video.
 */
export function fetchDirectorVideoUpscale(
  payload: FetchDirectorVideoUpscaleInput,
  signal?: AbortSignal
): Promise<{ videoUrl: string }> {
  return postJson<FetchDirectorVideoUpscaleInput, { videoUrl: string }>(
    "/api/director-videos/upscale",
    payload,
    "Director 1080p upscale failed",
    signal
  )
}

/**
 * Streams NDJSON events from `POST /api/casting-variants` as the Face Variation
 * Casting Director agent plans and generates 10 character portrait variants.
 *
 * @param payload - Selfie URL/data URI and optional steering notes.
 * @param onEvent - Callback invoked for each streamed `CastingStreamEvent`.
 * @param signal - Optional `AbortSignal`.
 */
export function streamCastingVariants(
  payload: FetchCastingVariantsInput,
  onEvent: (event: CastingStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  return postNdjsonStream<FetchCastingVariantsInput, CastingStreamEvent>(
    "/api/casting-variants",
    withAgentProvider({
      imageModel: currentImageModel(),
      mediaProvider: currentMediaProvider(),
      ...payload,
    }),
    "Face Variation Casting Director failed",
    onEvent,
    signal
  )
}

/**
 * Calls `PUT /api/casting-variants` to regenerate a single 3:4 portrait from its stored prompt.
 */
export function regenerateCastingVariant(
  payload: RegenerateCastingVariantInput,
  signal?: AbortSignal
): Promise<FaceVariantResultItem> {
  return putJson<RegenerateCastingVariantInput, FaceVariantResultItem>(
    "/api/casting-variants",
    {
      imageModel: currentImageModel(),
      mediaProvider: currentMediaProvider(),
      ...payload,
    },
    "Variant portrait regeneration failed",
    signal
  )
}

/**
 * Calls `PUT /api/burst-videos` to regenerate a single 5-second burst clip from its stored prompt.
 */
export function regenerateBurstVideo(
  payload: RegenerateBurstVideoInput,
  signal?: AbortSignal
): Promise<BurstVideoResultItem> {
  return putJson<RegenerateBurstVideoInput, BurstVideoResultItem>(
    "/api/burst-videos",
    {
      videoModel: currentVideoModel(),
      mediaProvider: currentMediaProvider(),
      ...payload,
    },
    "Burst video regeneration failed",
    signal
  )
}

/**
 * Calls `POST /api/burst-frames` to run the Frame Selects Editor on one burst clip.
 */
export function selectBurstFrames(
  payload: SelectBurstFramesInput,
  signal?: AbortSignal
): Promise<BurstFrameSet> {
  return postJson<SelectBurstFramesInput, BurstFrameSet>(
    "/api/burst-frames",
    withAgentProvider(payload),
    "Frame selection failed",
    signal
  )
}

/**
 * Calls `POST /api/character-sheets` to generate a single 16:9 Three-Panel Body
 * Composite character sheet on the selected image model.
 *
 * @param payload - Variant label, transformation, wardrobe, and portrait URL.
 * @param signal - Optional `AbortSignal`.
 * @returns Generated character sheet URL and metadata.
 */
export function fetchCharacterSheet(
  payload: CharacterSheetInput,
  signal?: AbortSignal
): Promise<CharacterSheetResult> {
  const sceneLightingImageUrl = currentSceneLightingImageUrl(payload.threadId)
  const sceneLightingStyleNote = currentSceneLightingStyleNote(payload.threadId)
  const includedPropSheets = currentIncludedPropSheets(payload.threadId)
  const propSheets =
    payload.propSheets ??
    (includedPropSheets.length > 0 ? includedPropSheets : undefined)
  return postJson<
    CharacterSheetInput & { mediaProvider?: MediaProviderId },
    CharacterSheetResult
  >(
    "/api/character-sheets",
    {
      facialWireframe: currentFacialWireframe(),
      imageModel: currentImageModel(),
      mediaProvider: currentMediaProvider(),
      ...(sceneLightingImageUrl ? { sceneLightingImageUrl } : {}),
      ...(sceneLightingStyleNote ? { sceneLightingStyleNote } : {}),
      ...payload,
      ...(propSheets ? { propSheets } : {}),
    },
    "Character sheet generation failed",
    signal
  )
}

/** Request payload for uploading a character's voice (`POST /api/character-voices`). */
export interface UploadCharacterVoiceInput {
  /** Base64 `data:` URI of the MP3, WAV, or M4A. */
  dataUri: string
  /** Original filename, kept for display. */
  fileName: string
  /** Cast slot the voice belongs to. */
  slot: number
  /** Thread identifier for folder scoping. */
  threadId: string
}

/**
 * Calls `POST /api/character-voices` to convert an uploaded voice to a small
 * MP3 and store it under the thread's uploads.
 *
 * @returns The stored MP3's public URL and duration in seconds.
 */
export function uploadCharacterVoice(
  payload: UploadCharacterVoiceInput,
  signal?: AbortSignal
): Promise<{ audioUrl: string; durationSeconds: number }> {
  return postJson<
    UploadCharacterVoiceInput,
    { audioUrl: string; durationSeconds: number }
  >("/api/character-voices", payload, "Failed to store the voice", signal)
}

/** Request payload for enhancing an uploaded character voice (`POST /api/character-voices/enhance`). */
export interface EnhanceCharacterVoiceInput {
  /** Provider override. Defaults to the top-bar selection. */
  mediaProvider?: MediaProviderId
  /** Local `/generated/...` URL of the uploaded voice MP3 to enhance. */
  audioUrl: string
  /** Cast slot the voice belongs to. */
  slot: number
  /** Thread identifier for folder scoping. */
  threadId: string
}

/**
 * Calls `POST /api/character-voices/enhance` to denoise an uploaded voice with
 * `veed/clean-audio` on fal.ai and apply a local `ffmpeg` de-muffle + loudness pass.
 *
 * @returns The stored enhanced MP3's public URL and duration in seconds.
 */
export function enhanceCharacterVoice(
  payload: EnhanceCharacterVoiceInput,
  signal?: AbortSignal
): Promise<{ audioUrl: string; durationSeconds: number }> {
  return postJson<
    EnhanceCharacterVoiceInput,
    { audioUrl: string; durationSeconds: number }
  >(
    "/api/character-voices/enhance",
    { mediaProvider: currentMediaProvider(), ...payload },
    "Failed to enhance the voice",
    signal
  )
}

/** Request payload for designing 3 Seed Audio 1.5 voice auditions (`POST /api/voice-design`). */
export interface FetchVoiceDesignInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  /** Optional user voice direction or signature-move notes. */
  directionNote?: string
  /** Character display label. */
  label: string
  /** Character's 16:9 image sheet URL or data URI. */
  sheetImageUrl: string
  /** Cast slot (`1`–`21`). */
  slot: number
  /** Optional world/era steering note from Step 01. */
  steeringNotes?: string
  /** Thread identifier for folder scoping. */
  threadId?: string
  /** Optional casting look transformation note. */
  transformation?: string
  /** Optional requested voice accent (e.g. "British (RP)", "Scottish", "French"). */
  voiceAccent?: string
  /** Optional wardrobe note. */
  wardrobe?: string
}

/** Request payload for retrying a single Seed Audio 1.5 voice option (`PUT /api/voice-design`). */
export interface RetryVoiceOptionInput {
  /** Provider override. Defaults to the top-bar selection. */
  mediaProvider?: MediaProviderId
  option: VoiceDesignOptionInput
  slot: number
  threadId?: string
}

/** Request payload for directing & rendering a Character Video Sheet (`POST /api/video-sheets`). */
export interface FetchVideoSheetInput {
  /** Studio agent backend provider override (`openai` or `codex`). */
  agentProvider?: AgentProviderId
  /** Character display label. */
  label: string
  /** Output resolution (`480p`, `720p`, `1080p`, or `4k`). */
  resolution?: BurstVideoResolution
  /** Character's 16:9 image sheet URL or data URI. */
  sheetImageUrl: string
  /** Optional user signature moves & character notes. */
  signatureNotes?: string
  /** Cast slot (`1`–`21`). */
  slot: number
  /** Optional world/era steering note from Step 01. */
  steeringNotes?: string
  /** Thread identifier for folder scoping. */
  threadId?: string
  /** Optional casting look transformation note. */
  transformation?: string
  /** Video model override. Defaults to the global top-bar selection. */
  videoModel?: VideoModelId
  /** Optional voice accent override for the talking close-up. */
  voiceAccent?: string
  /** Character's bound voice MP3 URL. */
  voiceAudioUrl: string
  /** Optional voice persona description (from Seed Audio 1.5 design). */
  voicePersonaDescription?: string
  /** Optional voice persona title. */
  voicePersonaTitle?: string
  /** Optional audition line spoken in the voice sample. */
  voiceSampleLine?: string
  /** Optional wardrobe note. */
  wardrobe?: string
}

/** Request payload for completing a 480p video sheet draft at 1080p (`POST /api/video-sheets/upscale`). */
export interface FetchVideoSheetUpscaleInput {
  draftId: string
  draftModelId: DirectorDraftModelId
  slot: number
  threadId?: string
}

/**
 * Streams NDJSON events from `POST /api/voice-design` as the Voice Designer
 * agent invents 3 contrasting character personas and synthesizes them with Seed Audio 1.5.
 */
export function streamVoiceDesign(
  payload: FetchVoiceDesignInput,
  onEvent: (event: VoiceDesignStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  return postNdjsonStream<FetchVoiceDesignInput, VoiceDesignStreamEvent>(
    "/api/voice-design",
    withAgentProvider({ mediaProvider: currentMediaProvider(), ...payload }),
    "Voice design failed",
    onEvent,
    signal
  )
}

/**
 * Calls `PUT /api/voice-design` to re-synthesize a single Seed Audio 1.5 voice option.
 */
export function retryVoiceOption(
  payload: RetryVoiceOptionInput,
  signal?: AbortSignal
): Promise<VoiceDesignOption> {
  return putJson<RetryVoiceOptionInput, VoiceDesignOption>(
    "/api/voice-design",
    { mediaProvider: currentMediaProvider(), ...payload },
    "Voice synthesis retry failed",
    signal
  )
}

/**
 * Streams NDJSON events from `POST /api/video-sheets` as the Video Sheet Director
 * writes and renders a 10-second screen test (close-up speaking + full-body turnaround).
 */
export function streamVideoSheet(
  payload: FetchVideoSheetInput,
  onEvent: (event: VideoSheetStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  return postNdjsonStream<FetchVideoSheetInput, VideoSheetStreamEvent>(
    "/api/video-sheets",
    withAgentProvider({
      videoModel: currentVideoModel(),
      mediaProvider: currentMediaProvider(),
      ...payload,
    }),
    "Video sheet generation failed",
    onEvent,
    signal
  )
}

/**
 * Calls `POST /api/video-sheets/upscale` to complete a 480p draft video sheet at 1080p.
 */
export function fetchVideoSheetUpscale(
  payload: FetchVideoSheetUpscaleInput,
  signal?: AbortSignal
): Promise<{ videoUrl: string }> {
  return postJson<FetchVideoSheetUpscaleInput, { videoUrl: string }>(
    "/api/video-sheets/upscale",
    payload,
    "Video sheet 1080p upscale failed",
    signal
  )
}

/**
 * Calls `POST /api/media` to persist an uploaded base64 `data:` URI to `public/generated/uploads/`
 * and returns its public `/generated/uploads/...` URL.
 */
export function persistUploadedMedia(
  payload: PersistUploadedMediaInput,
  signal?: AbortSignal
): Promise<{ url: string }> {
  return postJson<PersistUploadedMediaInput, { url: string }>(
    "/api/media",
    payload,
    "Failed to persist uploaded media",
    signal
  )
}
