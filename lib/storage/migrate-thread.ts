import {
  BURST_DEFINITIONS,
  type BurstVideoResolution,
  type CastingVividness,
  DEFAULT_ENABLED_BURST_IDS,
  DEFAULT_VIDEO_SHEET_RESOLUTION,
  DIRECTOR_DEFAULT_DURATION_SECONDS,
  DIRECTOR_DURATION_OPTIONS,
  type DirectorTechniqueSelection,
  FIRST_EXTRA_CHARACTER_SLOT,
  FIRST_UPLOADED_SHEET_SLOT,
  formatCharacterLabel,
  getBurstDurationSeconds,
  isBurstVideoResolution,
  isCastingVividness,
  isDirectorTechniqueId,
  isVideoModelId,
  MAX_CAST_SIZE,
  MAX_PROP_SHEETS,
  MAX_REFERENCE_IMAGES,
  MAX_SCENE_IMAGES,
  MAX_WARDROBE_IMAGES,
  PERFORMANCE_NOTES_MAX_LENGTH,
  PROP_LABEL_MAX_LENGTH,
  resolveBurstVideoResolution,
  resolveCastingVividness,
  resolveCharacterLabel,
  resolveDirectorTechniqueSelection,
  SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH,
  SCENE_STYLE_BLEND_MAX_LENGTH,
  sortBurstIds,
  VOICE_ACCENT_MAX_LENGTH,
  WARDROBE_NOTES_MAX_LENGTH,
} from "@/lib/pipeline/constants"
import type {
  BurstFrameSet,
  BurstId,
  BurstRun,
  BurstVideoResultItem,
  CastingRun,
  CharacterSheetResult,
  CharacterVideoSheet,
  CharacterVoice,
  CharacterVoiceAudition,
  DirectorChatMessage,
  DirectorRun,
  DirectorTake,
  DirectorVideoResultItem,
  ExtraCharacter,
  FaceVariantResultItem,
  PrevizState,
  PropSheet,
  PropSheetRef,
  SceneMoodBoardContribution,
  ShotListItem,
  UploadedCharacterSheet,
} from "@/lib/pipeline/types"

import { restoreProposal } from "@/lib/director/proposal-machine"
import { interruptPreviz } from "@/lib/previz/state"
import { isRunInFlight, restoreRunOutcome } from "@/lib/runs/run-machine"
import {
  isVideoSheetBusy,
  isVoiceAuditionBusy,
  restoreVideoSheet,
  restoreVoiceAudition,
} from "@/lib/video-sheets/machine"

import { type CastingThread, DEFAULT_THREAD_TITLE } from "./thread-types"

interface LegacyV1Variant extends Omit<FaceVariantResultItem, "status"> {
  status?: FaceVariantResultItem["status"]
  success?: boolean
}

interface LegacyV1Burst extends Omit<BurstVideoResultItem, "status"> {
  status?: BurstVideoResultItem["status"]
  success?: boolean
}

export interface LegacyOrV2ThreadRecord {
  burstResolution?: BurstVideoResolution
  burstResult?: {
    bursts: LegacyV1Burst[]
  } | null
  burstRun?: BurstRun | null
  castingResult?: {
    coherenceNote: string
    identityAnchor: string
    referenceRead: string
    variants: LegacyV1Variant[]
  } | null
  castingRun?: CastingRun | null
  castingVividness?: CastingVividness
  cameraLookLine?: string
  characterPerformanceNotes?: Record<number, string>
  characterSheets?: Record<number, CharacterSheetResult>
  characterVideoSheets?: Record<number, CharacterVideoSheet>
  characterVoiceAccents?: Record<number, string>
  characterVoices?: Record<number, CharacterVoice>
  createdAt?: number
  directorBrief?: string
  directorChat?: DirectorChatMessage[]
  directorDurationSeconds?: number
  directorFrameUrls?: string[]
  directorRun?: DirectorRun | null
  directorTakes?: DirectorTake[]
  directorTechnique?: DirectorTechniqueSelection
  enabledBurstIds?: BurstId[]
  extraCharacters?: ExtraCharacter[]
  id: string
  previz?: PrevizState | null
  previzHighFidelity?: boolean
  propSheets?: PropSheet[]
  sceneBrief?: string
  sceneDirectorNotes?: string
  sceneImages?: string[]
  sceneStillFileName?: string | null
  sceneStillImage?: string | null
  sceneStyleBlend?: string
  sceneStyleRoles?: SceneMoodBoardContribution[]
  schemaVersion?: number
  shotList?: ShotListItem[]
  selectedVariantNumbers?: number[]
  selfieFileName?: string | null
  selfieImage?: string | null
  selfieImages?: string[]
  sheetInheritSceneLighting?: boolean
  steeringNotes?: string
  title?: string
  titleManuallyEdited?: boolean
  updatedAt?: number
  uploadedCharacterSheets?: UploadedCharacterSheet[]
  videoSheetResolution?: BurstVideoResolution
  voiceAuditions?: Record<number, CharacterVoiceAudition>
  wardrobeImages?: string[]
  wardrobeNotes?: string
}

function sanitizeReferenceImages(
  images: unknown,
  fallbackSingle?: string | null,
  maxCount: number = MAX_REFERENCE_IMAGES
): string[] {
  const seen = new Set<string>()
  const unique: string[] = []
  const candidates = Array.isArray(images) ? images : []
  for (const item of candidates) {
    if (typeof item !== "string" || item.length === 0 || seen.has(item)) {
      continue
    }
    seen.add(item)
    unique.push(item)
    if (unique.length >= maxCount) return unique
  }
  if (
    unique.length === 0 &&
    typeof fallbackSingle === "string" &&
    fallbackSingle.length > 0
  ) {
    return [fallbackSingle]
  }
  return unique
}

function sanitizeSceneDirectorNotes(value: unknown): string {
  return typeof value === "string"
    ? value.slice(0, SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH)
    : ""
}

function sanitizeSceneStyleBlend(value: unknown): string {
  return typeof value === "string"
    ? value.slice(0, SCENE_STYLE_BLEND_MAX_LENGTH)
    : ""
}

function sanitizeSceneStyleRoles(
  roles: unknown,
  sceneImageCount: number
): SceneMoodBoardContribution[] {
  if (sceneImageCount < 2 || !Array.isArray(roles)) return []
  return roles
    .flatMap((item): SceneMoodBoardContribution[] => {
      if (!item || typeof item !== "object") return []
      const candidate = item as Record<string, unknown>
      const imageIndex =
        typeof candidate.imageIndex === "number" &&
        Number.isInteger(candidate.imageIndex) &&
        candidate.imageIndex >= 1 &&
        candidate.imageIndex <= sceneImageCount
          ? candidate.imageIndex
          : null
      const role =
        typeof candidate.role === "string" ? candidate.role.trim().slice(0, 40) : ""
      const contribution =
        typeof candidate.contribution === "string"
          ? candidate.contribution.trim().slice(0, 200)
          : ""
      if (imageIndex === null || !role || !contribution) return []
      return [{ contribution, imageIndex, role }]
    })
    .slice(0, MAX_SCENE_IMAGES)
}

function sanitizeWardrobeImages(images: unknown): string[] {
  if (!Array.isArray(images)) return []
  return images
    .filter((item): item is string => typeof item === "string" && item.length > 0)
    .slice(0, MAX_WARDROBE_IMAGES)
}

function sanitizeWardrobeNotes(notes: unknown): string {
  return typeof notes === "string"
    ? notes.slice(0, WARDROBE_NOTES_MAX_LENGTH)
    : ""
}

function sanitizePropSheetRefs(props: unknown): PropSheetRef[] {
  if (!Array.isArray(props)) return []
  return props
    .flatMap((item): PropSheetRef[] => {
      if (!item || typeof item !== "object") return []
      const candidate = item as Record<string, unknown>
      if (
        typeof candidate.imageUrl !== "string" ||
        candidate.imageUrl.length === 0
      ) {
        return []
      }
      const rawLabel =
        typeof candidate.label === "string" ? candidate.label.trim() : ""
      return [
        {
          imageUrl: candidate.imageUrl,
          label: rawLabel.slice(0, PROP_LABEL_MAX_LENGTH) || "Prop",
        },
      ]
    })
    .slice(0, MAX_PROP_SHEETS)
}

function sanitizeRestoredVariant(item: LegacyV1Variant): FaceVariantResultItem {
  const isReady =
    (item.status === "ready" || item.success === true) && Boolean(item.imageUrl)

  if (isReady) {
    return {
      imageUrl: item.imageUrl,
      label: formatCharacterLabel(item.variantNumber),
      prompt: item.prompt,
      status: "ready",
      transformation: item.transformation,
      variantNumber: item.variantNumber,
      wardrobe: item.wardrobe,
    }
  }

  return {
    error:
      item.error ??
      (item.status === "generating"
        ? "Generation interrupted before completion."
        : "Portrait generation failed."),
    label: formatCharacterLabel(item.variantNumber),
    prompt: item.prompt,
    status: "error",
    transformation: item.transformation,
    variantNumber: item.variantNumber,
    wardrobe: item.wardrobe,
  }
}

function sanitizeRestoredSheets(
  sheets: Record<number, CharacterSheetResult> | undefined
): Record<number, CharacterSheetResult> {
  return Object.fromEntries(
    Object.entries(sheets ?? {}).flatMap(
      ([key, sheet]): [number, CharacterSheetResult][] => {
        if (!sheet) return []
        const variantNumber = sheet.variantNumber || Number(key)
        return [
          [
            variantNumber,
            {
              ...sheet,
              label: resolveCharacterLabel(variantNumber, sheet.label),
              variantNumber,
            },
          ],
        ]
      }
    )
  )
}

/** Keeps saved voices that name a real cast slot and a stored file; threads saved before voices existed have none. */
function sanitizeRestoredVoices(
  voices: Record<number, CharacterVoice> | undefined
): Record<number, CharacterVoice> {
  return Object.fromEntries(
    Object.entries(voices ?? {}).flatMap(
      ([key, voice]): [number, CharacterVoice][] => {
        const slot = Number(key)
        if (!Number.isInteger(slot) || slot < 1 || slot > MAX_CAST_SIZE)
          return []
        if (typeof voice?.audioUrl !== "string" || !voice.audioUrl) return []
        return [
          [
            slot,
            {
              audioUrl: voice.audioUrl,
              durationSeconds: Number(voice.durationSeconds) || 0,
              ...(typeof voice.enhancedAudioUrl === "string" &&
              voice.enhancedAudioUrl.startsWith("/generated/")
                ? { enhancedAudioUrl: voice.enhancedAudioUrl }
                : {}),
              fileName:
                typeof voice.fileName === "string"
                  ? voice.fileName
                  : "voice.mp3",
              ...(typeof voice.originalAudioUrl === "string" &&
              voice.originalAudioUrl.startsWith("/generated/")
                ? { originalAudioUrl: voice.originalAudioUrl }
                : {}),
              ...(typeof voice.personaDescription === "string" &&
              voice.personaDescription.trim()
                ? { personaDescription: voice.personaDescription }
                : {}),
              ...(typeof voice.personaTitle === "string" &&
              voice.personaTitle.trim()
                ? { personaTitle: voice.personaTitle }
                : {}),
              ...(voice.source === "generated" || voice.source === "uploaded"
                ? { source: voice.source }
                : {}),
            },
          ],
        ]
      }
    )
  )
}

/** Keeps saved per-character signature moves / performance notes for real cast slots. */
function sanitizeRestoredPerformanceNotes(
  notes: Record<number, string> | undefined
): Record<number, string> {
  return Object.fromEntries(
    Object.entries(notes ?? {}).flatMap(([key, value]): [number, string][] => {
      const slot = Number(key)
      if (!Number.isInteger(slot) || slot < 1 || slot > MAX_CAST_SIZE) return []
      if (typeof value !== "string") return []
      const trimmed = value.slice(0, PERFORMANCE_NOTES_MAX_LENGTH)
      return trimmed.length > 0 ? [[slot, trimmed]] : []
    })
  )
}

/** Keeps saved per-character voice accent overrides for real cast slots. */
function sanitizeRestoredVoiceAccents(
  accents: Record<number, string> | undefined
): Record<number, string> {
  return Object.fromEntries(
    Object.entries(accents ?? {}).flatMap(([key, value]): [number, string][] => {
      const slot = Number(key)
      if (!Number.isInteger(slot) || slot < 1 || slot > MAX_CAST_SIZE) return []
      if (typeof value !== "string") return []
      const trimmed = value.trim().slice(0, VOICE_ACCENT_MAX_LENGTH)
      return trimmed.length > 0 ? [[slot, trimmed]] : []
    })
  )
}

/** Restores Seed Audio 1.5 voice auditions keyed by cast slot, converting interrupted runs into retryable errors. */
function sanitizeRestoredVoiceAuditions(
  auditions: Record<number, CharacterVoiceAudition> | undefined
): Record<number, CharacterVoiceAudition> {
  return Object.fromEntries(
    Object.entries(auditions ?? {}).flatMap(
      ([key, audition]): [number, CharacterVoiceAudition][] => {
        const slot = Number(key)
        if (!Number.isInteger(slot) || slot < 1 || slot > MAX_CAST_SIZE) {
          return []
        }
        const restored = restoreVoiceAudition(audition)
        return restored ? [[slot, restored]] : []
      }
    )
  )
}

/** Restores Step 04 Character Video Sheets keyed by cast slot, converting interrupted renders/upscales into retryable errors. */
function sanitizeRestoredVideoSheets(
  sheets: Record<number, CharacterVideoSheet> | undefined
): Record<number, CharacterVideoSheet> {
  return Object.fromEntries(
    Object.entries(sheets ?? {}).flatMap(
      ([key, sheet]): [number, CharacterVideoSheet][] => {
        const slot = Number(key)
        if (!Number.isInteger(slot) || slot < 1 || slot > MAX_CAST_SIZE) {
          return []
        }
        const restored = restoreVideoSheet(sheet)
        return restored ? [[slot, restored]] : []
      }
    )
  )
}

/** Drops malformed additional characters, keeping one per reserved cast slot in slot order. */
function sanitizeRestoredExtraCharacters(
  characters: ExtraCharacter[] | undefined
): ExtraCharacter[] {
  const valid = (characters ?? []).filter(
    (character) =>
      character?.id &&
      character.imageUrl &&
      Number.isInteger(character.slot) &&
      character.slot >= FIRST_EXTRA_CHARACTER_SLOT &&
      character.slot < FIRST_UPLOADED_SHEET_SLOT
  )
  const bySlot = new Map(
    valid.toReversed().map((character): [number, ExtraCharacter] => {
      const wardrobeImages = sanitizeWardrobeImages(character.wardrobeImages)
      const wardrobeNotes = sanitizeWardrobeNotes(character.wardrobeNotes)
      return [
        character.slot,
        {
          fileName: character.fileName ?? "",
          id: character.id,
          imageUrl: character.imageUrl,
          label: resolveCharacterLabel(character.slot, character.label),
          slot: character.slot,
          ...(wardrobeImages.length > 0 ? { wardrobeImages } : {}),
          ...(wardrobeNotes ? { wardrobeNotes } : {}),
        },
      ]
    })
  )

  return [...bySlot.values()].toSorted((a, b) => a.slot - b.slot)
}

/** Drops malformed user-uploaded character sheets, keeping one per reserved cast slot in slot order. */
function sanitizeRestoredUploadedCharacterSheets(
  sheets: UploadedCharacterSheet[] | undefined
): UploadedCharacterSheet[] {
  const valid = (sheets ?? []).filter(
    (sheet) =>
      sheet?.id &&
      sheet.sheetImageUrl &&
      Number.isInteger(sheet.slot) &&
      sheet.slot >= FIRST_UPLOADED_SHEET_SLOT &&
      sheet.slot <= MAX_CAST_SIZE
  )
  const bySlot = new Map(
    valid.toReversed().map((sheet): [number, UploadedCharacterSheet] => [
      sheet.slot,
      {
        fileName: sheet.fileName ?? "",
        id: sheet.id,
        label: resolveCharacterLabel(sheet.slot, sheet.label),
        sheetImageUrl: sheet.sheetImageUrl,
        slot: sheet.slot,
      },
    ])
  )

  return [...bySlot.values()].toSorted((a, b) => a.slot - b.slot)
}

const CANONICAL_BURST_ID_BY_GRAMMAR: Readonly<Record<string, BurstId>> =
  Object.fromEntries(
    BURST_DEFINITIONS.map((def) => [def.grammar.toLowerCase(), def.burstId])
  )

/**
 * Maps a stored burst's `grammar` to its canonical alphabetical `BurstId` (`A`–`F`),
 * keeping legacy 3-burst or pre-alphabetical threads aligned with the current grid.
 */
function resolveCanonicalBurstId(
  burstId: BurstId,
  grammar?: string
): BurstId {
  const mapped = grammar
    ? CANONICAL_BURST_ID_BY_GRAMMAR[grammar.trim().toLowerCase()]
    : undefined
  return mapped ?? burstId
}

/**
 * Restores a draft's 1080p completion state (shared by burst and director
 * drafts). A completion that was still running when the page closed is surfaced
 * as an error so it can be retried, since its result can no longer be delivered
 * to this session.
 */
function sanitizeRestoredUpscale(
  item: Pick<
    DirectorVideoResultItem,
    "upscaledVideoUrl" | "upscaleError" | "upscaleStatus"
  >,
  fallbackError: string
): Pick<
  DirectorVideoResultItem,
  "upscaledVideoUrl" | "upscaleError" | "upscaleStatus"
> {
  if (item.upscaleStatus === "ready" && item.upscaledVideoUrl) {
    return { upscaledVideoUrl: item.upscaledVideoUrl, upscaleStatus: "ready" }
  }

  if (item.upscaleStatus === "generating") {
    return {
      upscaleError: "Upscale interrupted before completion.",
      upscaleStatus: "error",
    }
  }

  if (item.upscaleStatus === "error") {
    return {
      upscaleError: item.upscaleError ?? fallbackError,
      upscaleStatus: "error",
    }
  }

  return {}
}

function sanitizeRestoredBurst(item: LegacyV1Burst): BurstVideoResultItem {
  const burstId = resolveCanonicalBurstId(item.burstId, item.grammar)
  const fallbackDuration = getBurstDurationSeconds(burstId)
  const resolution = isBurstVideoResolution(item.resolution)
    ? item.resolution
    : undefined
  const videoModel = isVideoModelId(item.videoModel)
    ? item.videoModel
    : undefined
  const isReady =
    (item.status === "ready" || item.success === true) && Boolean(item.videoUrl)

  if (isReady) {
    return {
      burstId,
      ...(item.draftId ? { draftId: item.draftId } : {}),
      ...(item.draftModelId ? { draftModelId: item.draftModelId } : {}),
      durationSeconds: item.durationSeconds ?? fallbackDuration,
      grammar: item.grammar,
      prompt: item.prompt,
      ...(resolution ? { resolution } : {}),
      ...sanitizeRestoredUpscale(item, "Burst 1080p upscale failed."),
      status: "ready",
      title: item.title,
      ...(videoModel ? { videoModel } : {}),
      videoUrl: item.videoUrl,
    }
  }

  return {
    burstId,
    durationSeconds: item.durationSeconds ?? fallbackDuration,
    error:
      item.error ??
      (item.status === "generating"
        ? "Generation interrupted before completion."
        : "Burst video generation failed."),
    grammar: item.grammar,
    prompt: item.prompt,
    ...(resolution ? { resolution } : {}),
    status: "error",
    title: item.title,
    ...(videoModel ? { videoModel } : {}),
  }
}

function sanitizeRestoredDirectorVideo(
  item: DirectorVideoResultItem,
  fallbackDurationSeconds: number
): DirectorVideoResultItem {
  const resolution = isBurstVideoResolution(item.resolution)
    ? item.resolution
    : undefined
  const videoModel = isVideoModelId(item.videoModel)
    ? item.videoModel
    : undefined
  const base = {
    durationSeconds: item.durationSeconds ?? fallbackDurationSeconds,
    prompt: item.prompt,
    ...(resolution ? { resolution } : {}),
    stageArchitecture: item.stageArchitecture,
    styleLabel: item.styleLabel,
    variationNumber: item.variationNumber,
    ...(videoModel ? { videoModel } : {}),
  }

  if (item.status === "ready" && (item.videoUrl || item.promptJsonUrl)) {
    return {
      ...base,
      draftId: item.draftId,
      draftModelId: item.draftModelId,
      promptJsonUrl: item.promptJsonUrl,
      promptTxtUrl: item.promptTxtUrl,
      ...sanitizeRestoredUpscale(item, "Director 1080p upscale failed."),
      status: "ready",
      videoUrl: item.videoUrl,
    }
  }

  return {
    ...base,
    error:
      item.error ??
      (item.status === "generating"
        ? "Generation interrupted before completion."
        : "Director draft generation failed."),
    status: "error",
  }
}

function sanitizeRestoredDirectorRun(
  run: DirectorRun | null | undefined
): DirectorRun | null {
  if (!run) return null

  const fallbackDurationSeconds =
    run.inputs?.durationSeconds ?? DIRECTOR_DEFAULT_DURATION_SECONDS
  const videos = (run.videos ?? []).map((video) =>
    sanitizeRestoredDirectorVideo(video, fallbackDurationSeconds)
  )
  const hasVideos = videos.length > 0

  const sanitizedInputs = run.inputs
    ? {
        ...run.inputs,
        directorTechnique: isDirectorTechniqueId(run.inputs.directorTechnique)
          ? run.inputs.directorTechnique
          : undefined,
      }
    : undefined

  return {
    ...restoreRunOutcome(run, hasVideos, "Epic Director run was interrupted."),
    inputs: sanitizedInputs,
    promptsOnly: run.promptsOnly,
    videos,
  }
}

/** Restores chat takes, turning a draft that was still rendering into a retryable error. */
function sanitizeRestoredDirectorTakes(
  takes: DirectorTake[] | undefined,
  fallbackDurationSeconds: number
): DirectorTake[] {
  return (takes ?? [])
    .filter(
      (take) =>
        Boolean(take?.id) &&
        Array.isArray(take.videos) &&
        take.videos.length > 0
    )
    .map((take) => ({
      ...take,
      videos: take.videos.map((video) =>
        sanitizeRestoredDirectorVideo(video, fallbackDurationSeconds)
      ),
    }))
}

/** Restores the director chat; a proposal that was mid-render counts as rendered once its take exists. */
function sanitizeRestoredDirectorChat(
  messages: DirectorChatMessage[] | undefined,
  takes: readonly DirectorTake[]
): DirectorChatMessage[] {
  return (messages ?? [])
    .filter(
      (message) =>
        Boolean(message?.id) &&
        typeof message.text === "string" &&
        (message.role === "assistant" ||
          message.role === "note" ||
          message.role === "user")
    )
    .map((message) => {
      const { proposal } = message
      if (proposal?.state !== "rendering") return message

      const hasTake = takes.some((take) => take.id === proposal.takeId)
      return { ...message, proposal: restoreProposal(proposal, hasTake) }
    })
}

function sanitizeRestoredSelects(
  selects: BurstRun["selects"],
  idRemap?: ReadonlyMap<BurstId, BurstId>
): BurstRun["selects"] {
  if (!selects) return undefined

  return Object.fromEntries(
    Object.values(selects).flatMap((set): [BurstId, BurstFrameSet][] => {
      if (!set) return []
      const burstId = idRemap?.get(set.burstId) ?? set.burstId
      const restored =
        set.status === "generating"
          ? {
              ...set,
              burstId,
              error: "Frame selection interrupted before completion.",
              frames: [],
              status: "error" as const,
            }
          : { ...set, burstId, frames: set.frames ?? [] }
      return [[burstId, restored]]
    })
  )
}

function restoreCastingRun(raw: LegacyOrV2ThreadRecord): CastingRun | null {
  if (raw.castingRun) {
    const variants = (raw.castingRun.variants ?? []).map((v) =>
      sanitizeRestoredVariant(v)
    )
    const hasVariants = variants.length > 0
    const propSheets = sanitizePropSheetRefs(raw.castingRun.propSheets)
    const referenceImages = sanitizeReferenceImages(
      raw.castingRun.referenceImages
    )
    const wardrobeImages = sanitizeWardrobeImages(raw.castingRun.wardrobeImages)
    const wardrobeNotes = sanitizeWardrobeNotes(raw.castingRun.wardrobeNotes)
    return {
      coherenceNote: raw.castingRun.coherenceNote,
      ...restoreRunOutcome(
        raw.castingRun,
        hasVariants,
        "Casting run was interrupted."
      ),
      identityAnchor: raw.castingRun.identityAnchor,
      isDirectCast: raw.castingRun.isDirectCast,
      ...(raw.castingRun.lightLock
        ? { lightLock: raw.castingRun.lightLock }
        : {}),
      ...(propSheets.length > 0 ? { propSheets } : {}),
      ...(referenceImages.length > 0 ? { referenceImages } : {}),
      referenceRead: raw.castingRun.referenceRead,
      variants,
      ...(isCastingVividness(raw.castingRun.vividness)
        ? { vividness: raw.castingRun.vividness }
        : {}),
      ...(wardrobeImages.length > 0 ? { wardrobeImages } : {}),
      ...(wardrobeNotes ? { wardrobeNotes } : {}),
    }
  }
  if (raw.castingResult) {
    return {
      coherenceNote: raw.castingResult.coherenceNote,
      identityAnchor: raw.castingResult.identityAnchor,
      referenceRead: raw.castingResult.referenceRead,
      status: "done",
      variants: raw.castingResult.variants.map((v) =>
        sanitizeRestoredVariant(v)
      ),
    }
  }
  return null
}

/** Makes detached generation work retryable when reopening a thread in the studio. */
export function restoreInterruptedThreadRuns(
  thread: CastingThread
): CastingThread {
  const { burstRun, castingRun, directorRun, directorTakes } = thread
  const recoverCasting =
    isRunInFlight(castingRun) ||
    castingRun?.variants.some((variant) => variant.status === "generating")
  const recoverBursts =
    isRunInFlight(burstRun) ||
    burstRun?.bursts.some(
      (burst) =>
        burst.status === "generating" || burst.upscaleStatus === "generating"
    ) ||
    Object.values(burstRun?.selects ?? {}).some(
      (set) => set?.status === "generating"
    )
  const isDraftInFlight = (video: DirectorVideoResultItem) =>
    video.status === "generating" || video.upscaleStatus === "generating"
  const recoverDirector =
    isRunInFlight(directorRun) || directorRun?.videos.some(isDraftInFlight)
  const recoverTakes = directorTakes.some((take) =>
    take.videos.some(isDraftInFlight)
  )
  const recoverProposals = thread.directorChat.some(
    (message) => message.proposal?.state === "rendering"
  )
  const recoverVoiceAuditions = Object.values(thread.voiceAuditions).some(
    (audition) => isVoiceAuditionBusy(audition)
  )
  const recoverVideoSheets = Object.values(thread.characterVideoSheets).some(
    (sheet) => isVideoSheetBusy(sheet)
  )

  if (
    !recoverCasting &&
    !recoverBursts &&
    !recoverDirector &&
    !recoverTakes &&
    !recoverProposals &&
    !recoverVoiceAuditions &&
    !recoverVideoSheets
  ) {
    return thread
  }

  const takes = recoverTakes
    ? sanitizeRestoredDirectorTakes(
        directorTakes,
        directorRun?.inputs?.durationSeconds ?? DIRECTOR_DEFAULT_DURATION_SECONDS
      )
    : directorTakes

  return {
    ...thread,
    burstRun: recoverBursts ? restoreBurstRun(thread) : burstRun,
    castingRun: recoverCasting ? restoreCastingRun(thread) : castingRun,
    characterVideoSheets: recoverVideoSheets
      ? sanitizeRestoredVideoSheets(thread.characterVideoSheets)
      : thread.characterVideoSheets,
    directorChat: recoverProposals
      ? sanitizeRestoredDirectorChat(thread.directorChat, takes)
      : thread.directorChat,
    directorRun: recoverDirector
      ? sanitizeRestoredDirectorRun(directorRun)
      : directorRun,
    directorTakes: takes,
    voiceAuditions: recoverVoiceAuditions
      ? sanitizeRestoredVoiceAuditions(thread.voiceAuditions)
      : thread.voiceAuditions,
  }
}

function restoreBurstRun(raw: LegacyOrV2ThreadRecord): BurstRun | null {
  if (raw.burstRun) {
    const rawBursts = raw.burstRun.bursts ?? []
    const idRemap = new Map<BurstId, BurstId>(
      rawBursts.map((b) => [
        b.burstId,
        resolveCanonicalBurstId(b.burstId, b.grammar),
      ])
    )
    const bursts = rawBursts.map((b) => sanitizeRestoredBurst(b))
    const hasBursts = bursts.length > 0
    const inputs = raw.burstRun.inputs
      ? {
          ...raw.burstRun.inputs,
          ...(raw.burstRun.inputs.burstIds
            ? {
                burstIds: sortBurstIds(
                  raw.burstRun.inputs.burstIds.map(
                    (id) => idRemap.get(id) ?? id
                  )
                ),
              }
            : {}),
          ...(raw.burstRun.inputs.resolution !== undefined
            ? {
                resolution: resolveBurstVideoResolution(
                  raw.burstRun.inputs.resolution
                ),
              }
            : {}),
        }
      : undefined
    return {
      bursts,
      ...restoreRunOutcome(
        raw.burstRun,
        hasBursts,
        "Burst shooting run was interrupted."
      ),
      inputs,
      selects: sanitizeRestoredSelects(raw.burstRun.selects, idRemap),
    }
  }
  if (raw.burstResult) {
    return {
      bursts: raw.burstResult.bursts.map((b) => sanitizeRestoredBurst(b)),
      status: "done",
    }
  }
  return null
}

function sanitizeEnabledBurstIds(
  rawIds: unknown,
  restoredBurstRun: BurstRun | null
): BurstId[] {
  if (Array.isArray(rawIds)) {
    return sortBurstIds(
      rawIds.filter((id): id is BurstId => typeof id === "string")
    )
  }
  const fromRun = sortBurstIds(
    (restoredBurstRun?.bursts ?? []).map((burst) => burst.burstId)
  )
  return fromRun.length > 0 ? fromRun : [...DEFAULT_ENABLED_BURST_IDS]
}

/**
 * Migrates a v1 or v2 IndexedDB thread record into a clean v2 `CastingThread`,
 * converting any interrupted in-flight assets into recoverable `"error"` states.
 */
export function migrateThreadRecord(
  raw: LegacyOrV2ThreadRecord
): CastingThread {
  const now = Date.now()
  const burstRun = restoreBurstRun(raw)

  const directorTakes = sanitizeRestoredDirectorTakes(
    raw.directorTakes,
    raw.directorRun?.inputs?.durationSeconds ??
      DIRECTOR_DEFAULT_DURATION_SECONDS
  )

  const selfieImages = sanitizeReferenceImages(raw.selfieImages, raw.selfieImage)
  const sceneImages = sanitizeReferenceImages(
    raw.sceneImages,
    raw.sceneStillImage,
    MAX_SCENE_IMAGES
  )
  const sceneStyleBlend =
    sceneImages.length > 1 ? sanitizeSceneStyleBlend(raw.sceneStyleBlend) : ""
  const sceneStyleRoles = sanitizeSceneStyleRoles(
    raw.sceneStyleRoles,
    sceneImages.length
  )

  return {
    burstResolution: resolveBurstVideoResolution(
      raw.burstResolution ?? burstRun?.inputs?.resolution
    ),
    burstRun,
    cameraLookLine: raw.cameraLookLine ?? "",
    castingRun: restoreCastingRun(raw),
    castingVividness: resolveCastingVividness(raw.castingVividness),
    characterPerformanceNotes: sanitizeRestoredPerformanceNotes(
      raw.characterPerformanceNotes
    ),
    characterSheets: sanitizeRestoredSheets(raw.characterSheets),
    characterVideoSheets: sanitizeRestoredVideoSheets(raw.characterVideoSheets),
    characterVoiceAccents: sanitizeRestoredVoiceAccents(
      raw.characterVoiceAccents
    ),
    characterVoices: sanitizeRestoredVoices(raw.characterVoices),
    createdAt: raw.createdAt ?? now,
    directorBrief: raw.directorBrief ?? "",
    directorChat: sanitizeRestoredDirectorChat(raw.directorChat, directorTakes),
    directorDurationSeconds: (
      DIRECTOR_DURATION_OPTIONS as readonly number[]
    ).includes(raw.directorDurationSeconds ?? -1)
      ? raw.directorDurationSeconds!
      : DIRECTOR_DEFAULT_DURATION_SECONDS,
    directorFrameUrls: raw.directorFrameUrls ?? [],
    directorRun: sanitizeRestoredDirectorRun(raw.directorRun),
    directorTakes,
    directorTechnique: resolveDirectorTechniqueSelection(raw.directorTechnique),
    enabledBurstIds: sanitizeEnabledBurstIds(raw.enabledBurstIds, burstRun),
    extraCharacters: sanitizeRestoredExtraCharacters(raw.extraCharacters),
    id: raw.id,
    previz: interruptPreviz(raw.previz),
    previzHighFidelity:
      raw.previzHighFidelity ??
      Boolean(raw.previz?.assets?.some((asset) => asset.modelUrl)),
    propSheets: raw.propSheets ?? [],
    sceneBrief: raw.sceneBrief ?? "",
    sceneDirectorNotes: sanitizeSceneDirectorNotes(raw.sceneDirectorNotes),
    sceneImages,
    sceneStillFileName: raw.sceneStillFileName ?? null,
    sceneStillImage: sceneImages[0] ?? null,
    sceneStyleBlend,
    sceneStyleRoles,
    schemaVersion: 2,
    selectedVariantNumbers: raw.selectedVariantNumbers ?? [],
    shotList: raw.shotList ?? [],
    selfieFileName: raw.selfieFileName ?? null,
    selfieImage: selfieImages[0] ?? null,
    selfieImages,
    sheetInheritSceneLighting: raw.sheetInheritSceneLighting ?? false,
    steeringNotes: raw.steeringNotes ?? "",
    title: raw.title ?? DEFAULT_THREAD_TITLE,
    titleManuallyEdited: raw.titleManuallyEdited ?? false,
    updatedAt: raw.updatedAt ?? now,
    uploadedCharacterSheets: sanitizeRestoredUploadedCharacterSheets(
      raw.uploadedCharacterSheets
    ),
    videoSheetResolution: isBurstVideoResolution(raw.videoSheetResolution)
      ? raw.videoSheetResolution
      : DEFAULT_VIDEO_SHEET_RESOLUTION,
    voiceAuditions: sanitizeRestoredVoiceAuditions(raw.voiceAuditions),
    wardrobeImages: sanitizeWardrobeImages(raw.wardrobeImages),
    wardrobeNotes: sanitizeWardrobeNotes(raw.wardrobeNotes),
  }
}
