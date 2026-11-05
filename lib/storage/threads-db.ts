import {
  DIRECTOR_DEFAULT_DURATION_SECONDS,
  DIRECTOR_DURATION_OPTIONS,
  FIRST_EXTRA_CHARACTER_SLOT,
  formatCharacterLabel,
  MAX_CAST_SIZE,
  resolveCharacterLabel,
} from "@/lib/pipeline/constants"
import type {
  BurstRun,
  BurstVideoResultItem,
  CastingRun,
  CharacterSheetResult,
  DirectorChatMessage,
  DirectorRun,
  DirectorTake,
  DirectorVideoResultItem,
  ExtraCharacter,
  FaceVariantResultItem,
  PropSheet,
} from "@/lib/pipeline/types"
import { truncateText } from "@/lib/utils"

const DB_NAME = "1777-casting-director-db"
const DB_VERSION = 1
const THREADS_STORE = "threads"
const META_STORE = "meta"
const ACTIVE_THREAD_META_KEY = "activeThreadId"
/** Maximum length for a sidebar thread title derived from free-form text. */
const THREAD_TITLE_MAX_LENGTH = 42

/** Default title assigned to a newly created casting thread. */
export const DEFAULT_THREAD_TITLE = "Untitled Casting"

/** Persisted generation thread stored in IndexedDB (`threads` object store, schema v2). */
export interface CastingThread {
  /** Progressive or completed Burst Shooting Director run (`Burst A`–`Burst C`). */
  burstRun: BurstRun | null
  /** Progressive or completed Face Variation Casting Director run (10 variants). */
  castingRun: CastingRun | null
  /** Editable "Shot on ..." look line the Scene Camera Analyst read from the scene still. */
  cameraLookLine: string
  /** True when the scene still was shot on a zoom lens, which allows the Epic Director to zoom. */
  cameraZoomLens: boolean
  /** Completed 16:9 Three-Panel Body Composite character sheets keyed by 1-based `variantNumber`. */
  characterSheets: Record<number, CharacterSheetResult>
  /** Epoch milliseconds when this thread was first created. */
  createdAt: number
  /** Optional concept brief for the Step 08 Epic Director. */
  directorBrief: string
  /** Conversation with the Epic Director about the drafts, oldest first. */
  directorChat: DirectorChatMessage[]
  /** Setpiece duration in seconds (`15`, `20`, or `30`) for the Epic Director. */
  directorDurationSeconds: number
  /** Ordered `imageUrl`s of the Step 07 stills selected as Epic Director references. */
  directorFrameUrls: string[]
  /** Progressive or completed Epic Director run (two 480p Seedance 2.5 drafts). */
  directorRun: DirectorRun | null
  /** Story progressions the Epic Director suggested for the Step 08 brief. */
  directorStoryIdeas: string[]
  /** Takes rendered from the director chat; `directorRun` is Take 1. */
  directorTakes: DirectorTake[]
  /** Additional characters beside the main one; their sheets live in `characterSheets` under slots `11`–`15`. */
  extraCharacters: ExtraCharacter[]
  /** Unique thread UUID. */
  id: string
  /** Prop sheets uploaded into the `05 · Props` group. */
  propSheets: PropSheet[]
  /** Schema version (`2` for canvas-based normalized run records). */
  schemaVersion: 2
  /** Optional user-provided scene brief for Step 4. */
  sceneBrief: string
  /** Filename of the uploaded 16:9 Scene Visual Still. */
  sceneStillFileName: string | null
  /** Local `/generated/uploads/...` URL or data URI of the uploaded 16:9 Scene Visual Still. */
  sceneStillImage: string | null
  /** Ordered list of 1-based variant numbers selected by the user in Step 2. */
  selectedVariantNumbers: number[]
  /** Filename of the uploaded user selfie. */
  selfieFileName: string | null
  /** Local `/generated/uploads/...` URL or data URI of the uploaded user selfie. */
  selfieImage: string | null
  /** Optional 1-line creative direction or world/era steering note for Step 1. */
  steeringNotes: string
  /** Display title shown in the shadcn sidebar thread list. */
  title: string
  /** True when the user explicitly renamed the thread in the sidebar. */
  titleManuallyEdited?: boolean
  /** Epoch milliseconds when this thread was last updated. */
  updatedAt: number
}

interface LegacyV1Variant extends Omit<FaceVariantResultItem, "status"> {
  status?: FaceVariantResultItem["status"]
  success?: boolean
}

interface LegacyV1Burst extends Omit<BurstVideoResultItem, "status"> {
  status?: BurstVideoResultItem["status"]
  success?: boolean
}

interface LegacyOrV2ThreadRecord {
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
  cameraLookLine?: string
  cameraZoomLens?: boolean
  characterSheets?: Record<number, CharacterSheetResult>
  createdAt?: number
  directorBrief?: string
  directorChat?: DirectorChatMessage[]
  directorDurationSeconds?: number
  directorFrameUrls?: string[]
  directorRun?: DirectorRun | null
  directorStoryIdeas?: string[]
  directorTakes?: DirectorTake[]
  extraCharacters?: ExtraCharacter[]
  id: string
  propSheets?: PropSheet[]
  sceneBrief?: string
  sceneStillFileName?: string | null
  sceneStillImage?: string | null
  schemaVersion?: number
  selectedVariantNumbers?: number[]
  selfieFileName?: string | null
  selfieImage?: string | null
  steeringNotes?: string
  title?: string
  titleManuallyEdited?: boolean
  updatedAt?: number
}

interface MetaRecord {
  key: string
  value: string
}

/** Resolves with the request's result, or rejects with its error (or `message` when it has none). */
function requestToPromise<T>(
  request: IDBRequest<T>,
  message: string
): Promise<T> {
  const { promise, reject, resolve } = Promise.withResolvers<T>()
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error ?? new Error(message))
  return promise
}

/** Resolves once the transaction commits, or rejects with its error (or `message` when it has none). */
function transactionDone(tx: IDBTransaction, message: string): Promise<void> {
  const { promise, reject, resolve } = Promise.withResolvers<void>()
  tx.oncomplete = () => resolve()
  tx.onerror = tx.onabort = () => reject(tx.error ?? new Error(message))
  return promise
}

let dbPromise: Promise<IDBDatabase> | null = null

function openCastingDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(
      new Error("IndexedDB is not available in this environment.")
    )
  }

  dbPromise ??= openDatabase().catch((error: unknown) => {
    dbPromise = null
    throw error
  })

  return dbPromise
}

function openDatabase(): Promise<IDBDatabase> {
  const request = indexedDB.open(DB_NAME, DB_VERSION)

  request.onupgradeneeded = () => {
    const db = request.result
    if (!db.objectStoreNames.contains(THREADS_STORE)) {
      const store = db.createObjectStore(THREADS_STORE, { keyPath: "id" })
      store.createIndex("updatedAt", "updatedAt", { unique: false })
    }
    if (!db.objectStoreNames.contains(META_STORE)) {
      db.createObjectStore(META_STORE, { keyPath: "key" })
    }
  }

  return requestToPromise(request, "Failed to open IndexedDB casting database.")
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
  if (!sheets) return {}

  const restored: Record<number, CharacterSheetResult> = {}
  for (const [key, sheet] of Object.entries(sheets)) {
    if (!sheet) continue
    const variantNumber = sheet.variantNumber || Number(key)
    restored[variantNumber] = {
      ...sheet,
      label: resolveCharacterLabel(variantNumber, sheet.label),
      variantNumber,
    }
  }
  return restored
}

/** Drops malformed additional characters, keeping one per reserved cast slot in slot order. */
function sanitizeRestoredExtraCharacters(
  characters: ExtraCharacter[] | undefined
): ExtraCharacter[] {
  const bySlot = new Map<number, ExtraCharacter>()
  for (const character of characters ?? []) {
    if (
      !character?.id ||
      !character.imageUrl ||
      !Number.isInteger(character.slot) ||
      character.slot < FIRST_EXTRA_CHARACTER_SLOT ||
      character.slot > MAX_CAST_SIZE ||
      bySlot.has(character.slot)
    ) {
      continue
    }
    bySlot.set(character.slot, {
      fileName: character.fileName ?? "",
      id: character.id,
      imageUrl: character.imageUrl,
      label: resolveCharacterLabel(character.slot, character.label),
      slot: character.slot,
    })
  }
  return [...bySlot.values()].toSorted((a, b) => a.slot - b.slot)
}

function sanitizeRestoredBurst(item: LegacyV1Burst): BurstVideoResultItem {
  const isReady =
    (item.status === "ready" || item.success === true) && Boolean(item.videoUrl)

  if (isReady) {
    return {
      burstId: item.burstId,
      durationSeconds: item.durationSeconds ?? 5,
      grammar: item.grammar,
      prompt: item.prompt,
      status: "ready",
      title: item.title,
      videoUrl: item.videoUrl,
    }
  }

  return {
    burstId: item.burstId,
    durationSeconds: item.durationSeconds ?? 5,
    error:
      item.error ??
      (item.status === "generating"
        ? "Generation interrupted before completion."
        : "Burst video generation failed."),
    grammar: item.grammar,
    prompt: item.prompt,
    status: "error",
    title: item.title,
  }
}

/**
 * Restores a draft's 1080p completion state. A completion that was still
 * running when the page closed is surfaced as an error so it can be retried,
 * since its result can no longer be delivered to this session.
 */
function sanitizeRestoredDirectorUpscale(
  item: DirectorVideoResultItem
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
      upscaleError: item.upscaleError ?? "Director 1080p upscale failed.",
      upscaleStatus: "error",
    }
  }

  return {}
}

function sanitizeRestoredDirectorVideo(
  item: DirectorVideoResultItem,
  fallbackDurationSeconds: number
): DirectorVideoResultItem {
  const base = {
    durationSeconds: item.durationSeconds ?? fallbackDurationSeconds,
    prompt: item.prompt,
    stageArchitecture: item.stageArchitecture,
    styleLabel: item.styleLabel,
    variationNumber: item.variationNumber,
  }

  if (item.status === "ready" && item.videoUrl) {
    return {
      ...base,
      draftId: item.draftId,
      draftModelId: item.draftModelId,
      ...sanitizeRestoredDirectorUpscale(item),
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

  return {
    error:
      run.status === "error"
        ? run.error
        : !hasVideos && run.status !== "done"
          ? "Epic Director run was interrupted."
          : undefined,
    inputs: run.inputs,
    status: hasVideos ? "done" : "error",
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
      return {
        ...message,
        proposal: { ...proposal, state: hasTake ? "rendered" : "pending" },
      }
    })
}

function sanitizeRestoredSelects(
  selects: BurstRun["selects"]
): BurstRun["selects"] {
  if (!selects) return undefined

  const restored: NonNullable<BurstRun["selects"]> = {}
  for (const set of Object.values(selects)) {
    if (!set) continue
    restored[set.burstId] =
      set.status === "generating"
        ? {
            ...set,
            error: "Frame selection interrupted before completion.",
            frames: [],
            status: "error",
          }
        : { ...set, frames: set.frames ?? [] }
  }
  return restored
}

/**
 * Migrates a v1 or v2 IndexedDB thread record into a clean v2 `CastingThread`,
 * converting any interrupted in-flight assets into recoverable `"error"` states.
 */
export function migrateThreadRecord(
  raw: LegacyOrV2ThreadRecord
): CastingThread {
  const now = Date.now()

  let castingRun: CastingRun | null = null
  if (raw.castingRun) {
    const variants = (raw.castingRun.variants ?? []).map((v) =>
      sanitizeRestoredVariant(v)
    )
    const hasVariants = variants.length > 0
    castingRun = {
      coherenceNote: raw.castingRun.coherenceNote,
      error:
        raw.castingRun.status === "error"
          ? raw.castingRun.error
          : !hasVariants && raw.castingRun.status !== "done"
            ? "Casting run was interrupted."
            : undefined,
      identityAnchor: raw.castingRun.identityAnchor,
      referenceRead: raw.castingRun.referenceRead,
      status: hasVariants ? "done" : "error",
      variants,
    }
  } else if (raw.castingResult) {
    castingRun = {
      coherenceNote: raw.castingResult.coherenceNote,
      identityAnchor: raw.castingResult.identityAnchor,
      referenceRead: raw.castingResult.referenceRead,
      status: "done",
      variants: raw.castingResult.variants.map((v) =>
        sanitizeRestoredVariant(v)
      ),
    }
  }

  let burstRun: BurstRun | null = null
  if (raw.burstRun) {
    const bursts = (raw.burstRun.bursts ?? []).map((b) =>
      sanitizeRestoredBurst(b)
    )
    const hasBursts = bursts.length > 0
    burstRun = {
      bursts,
      error:
        raw.burstRun.status === "error"
          ? raw.burstRun.error
          : !hasBursts && raw.burstRun.status !== "done"
            ? "Burst shooting run was interrupted."
            : undefined,
      inputs: raw.burstRun.inputs,
      selects: sanitizeRestoredSelects(raw.burstRun.selects),
      status: hasBursts ? "done" : "error",
    }
  } else if (raw.burstResult) {
    burstRun = {
      bursts: raw.burstResult.bursts.map((b) => sanitizeRestoredBurst(b)),
      status: "done",
    }
  }

  const directorTakes = sanitizeRestoredDirectorTakes(
    raw.directorTakes,
    raw.directorRun?.inputs?.durationSeconds ?? DIRECTOR_DEFAULT_DURATION_SECONDS
  )

  return {
    burstRun,
    cameraLookLine: raw.cameraLookLine ?? "",
    cameraZoomLens: raw.cameraZoomLens ?? false,
    castingRun,
    characterSheets: sanitizeRestoredSheets(raw.characterSheets),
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
    directorStoryIdeas: raw.directorStoryIdeas ?? [],
    directorTakes,
    extraCharacters: sanitizeRestoredExtraCharacters(raw.extraCharacters),
    id: raw.id,
    propSheets: raw.propSheets ?? [],
    sceneBrief: raw.sceneBrief ?? "",
    sceneStillFileName: raw.sceneStillFileName ?? null,
    sceneStillImage: raw.sceneStillImage ?? null,
    schemaVersion: 2,
    selectedVariantNumbers: raw.selectedVariantNumbers ?? [],
    selfieFileName: raw.selfieFileName ?? null,
    selfieImage: raw.selfieImage ?? null,
    steeringNotes: raw.steeringNotes ?? "",
    title: raw.title ?? DEFAULT_THREAD_TITLE,
    titleManuallyEdited: raw.titleManuallyEdited ?? false,
    updatedAt: raw.updatedAt ?? now,
  }
}

/**
 * Collects all `/generated/...` local filesystem paths referenced by a thread.
 */
export function collectThreadMediaUrls(thread: CastingThread): string[] {
  const urls: string[] = []

  if (thread.selfieImage?.startsWith("/generated/")) {
    urls.push(thread.selfieImage)
  }
  if (thread.sceneStillImage?.startsWith("/generated/")) {
    urls.push(thread.sceneStillImage)
  }
  for (const prop of thread.propSheets) {
    if (prop.imageUrl.startsWith("/generated/")) {
      urls.push(prop.imageUrl)
    }
  }
  for (const character of thread.extraCharacters) {
    if (character.imageUrl.startsWith("/generated/")) {
      urls.push(character.imageUrl)
    }
  }

  if (thread.castingRun) {
    for (const variant of thread.castingRun.variants) {
      if (variant.imageUrl?.startsWith("/generated/")) {
        urls.push(variant.imageUrl)
      }
    }
  }

  for (const sheet of Object.values(thread.characterSheets)) {
    if (sheet?.sheetImageUrl?.startsWith("/generated/")) {
      urls.push(sheet.sheetImageUrl)
    }
  }

  if (thread.burstRun) {
    for (const burst of thread.burstRun.bursts) {
      if (burst.videoUrl?.startsWith("/generated/")) {
        urls.push(burst.videoUrl)
      }
    }
    for (const set of Object.values(thread.burstRun.selects ?? {})) {
      for (const frame of set?.frames ?? []) {
        if (frame.imageUrl.startsWith("/generated/")) {
          urls.push(frame.imageUrl)
        }
      }
    }
  }

  for (const video of [
    ...(thread.directorRun?.videos ?? []),
    ...thread.directorTakes.flatMap((take) => take.videos),
  ]) {
    if (video.videoUrl?.startsWith("/generated/")) {
      urls.push(video.videoUrl)
    }
    if (video.upscaledVideoUrl?.startsWith("/generated/")) {
      urls.push(video.upscaledVideoUrl)
    }
  }

  return [...new Set(urls)]
}

/** Formats `date` in local time as `YYYY-MM-DD-HHmmss`. */
function formatThreadTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `${day}-${time}`
}

let lastTimestampPrefix = ""
let lastSequence = 0

/**
 * Generates a human-readable thread identifier in the format `YYYY-MM-DD-HHmmss`
 * (e.g. `2026-11-04-113221`).
 *
 * Appends a sequence counter if multiple threads are created within the same second
 * to ensure uniqueness.
 */
export function createReadableThreadId(
  dateInput: Date | number = new Date()
): string {
  const base = formatThreadTimestamp(new Date(dateInput))
  if (base === lastTimestampPrefix) {
    lastSequence += 1
    return `${base}-${lastSequence}`
  }

  lastTimestampPrefix = base
  lastSequence = 0
  return base
}

const READABLE_THREAD_ID_PATTERN = /^\d{4}-\d{2}-\d{2}-\d{6}(-\d+)?$/

/**
 * Returns true if the ID follows the `YYYY-MM-DD-HHmmss` (optionally `-N`) format.
 */
export function isReadableThreadId(id: string): boolean {
  return READABLE_THREAD_ID_PATTERN.test(id)
}

/**
 * Builds a `YYYY-MM-DD-HHmmss` thread ID from `createdAt` that does not collide
 * with any ID in `takenIds`, appending `-1`, `-2`, ... when needed.
 */
export function createUniqueReadableThreadId(
  createdAt: number,
  takenIds: ReadonlySet<string>
): string {
  const base = formatThreadTimestamp(new Date(createdAt))

  if (!takenIds.has(base)) return base

  let sequence = 1
  while (takenIds.has(`${base}-${sequence}`)) sequence += 1
  return `${base}-${sequence}`
}

/**
 * Returns a copy of the thread with `id` set to `newId` and every
 * `/generated/<oldId>/...` media URL rewritten to `/generated/<newId>/...`.
 */
export function rebaseThreadMediaUrls(
  thread: CastingThread,
  oldId: string,
  newId: string
): CastingThread {
  const oldPrefix = `/generated/${oldId}/`
  const newPrefix = `/generated/${newId}/`

  function rebase<T extends string | null | undefined>(url: T): T {
    if (typeof url !== "string" || !url.startsWith(oldPrefix)) return url
    return `${newPrefix}${url.slice(oldPrefix.length)}` as T
  }

  const rebaseCharacterSheets = <T extends { sheetImageUrl: string }>(
    sheets: readonly T[]
  ): T[] =>
    sheets.map((sheet) => ({
      ...sheet,
      sheetImageUrl: rebase(sheet.sheetImageUrl),
    }))

  const characterSheets: Record<number, CharacterSheetResult> = {}
  for (const [key, sheet] of Object.entries(thread.characterSheets)) {
    characterSheets[Number(key)] = {
      ...sheet,
      sheetImageUrl: rebase(sheet.sheetImageUrl),
    }
  }

  return {
    ...thread,
    burstRun: thread.burstRun
      ? {
          ...thread.burstRun,
          bursts: thread.burstRun.bursts.map((burst) => ({
            ...burst,
            videoUrl: rebase(burst.videoUrl),
          })),
          selects: thread.burstRun.selects
            ? Object.fromEntries(
                Object.entries(thread.burstRun.selects).map(([id, set]) => [
                  id,
                  set && {
                    ...set,
                    frames: set.frames.map((frame) => ({
                      ...frame,
                      imageUrl: rebase(frame.imageUrl),
                    })),
                    sourceVideoUrl: rebase(set.sourceVideoUrl),
                  },
                ])
              )
            : undefined,
        }
      : null,
    castingRun: thread.castingRun
      ? {
          ...thread.castingRun,
          variants: thread.castingRun.variants.map((variant) => ({
            ...variant,
            imageUrl: rebase(variant.imageUrl),
          })),
        }
      : null,
    characterSheets,
    directorFrameUrls: thread.directorFrameUrls.map((url) => rebase(url)),
    directorTakes: thread.directorTakes.map((take) => ({
      ...take,
      videos: take.videos.map((video) => ({
        ...video,
        upscaledVideoUrl: rebase(video.upscaledVideoUrl),
        videoUrl: rebase(video.videoUrl),
      })),
    })),
    directorRun: thread.directorRun
      ? {
          ...thread.directorRun,
          inputs: thread.directorRun.inputs && {
            ...thread.directorRun.inputs,
            characterSheets: rebaseCharacterSheets(
              thread.directorRun.inputs.characterSheets
            ),
            frames: thread.directorRun.inputs.frames.map((frame) => ({
              ...frame,
              imageUrl: rebase(frame.imageUrl),
            })),
          },
          videos: thread.directorRun.videos.map((video) => ({
            ...video,
            upscaledVideoUrl: rebase(video.upscaledVideoUrl),
            videoUrl: rebase(video.videoUrl),
          })),
        }
      : null,
    extraCharacters: thread.extraCharacters.map((character) => ({
      ...character,
      imageUrl: rebase(character.imageUrl),
    })),
    id: newId,
    propSheets: thread.propSheets.map((prop) => ({
      ...prop,
      imageUrl: rebase(prop.imageUrl),
    })),
    sceneStillImage: rebase(thread.sceneStillImage),
    selfieImage: rebase(thread.selfieImage),
  }
}

/**
 * Creates a fresh default `CastingThread` instance.
 */
export function createEmptyThread(id?: string): CastingThread {
  const now = Date.now()
  const threadId = id ?? createReadableThreadId(new Date(now))

  return {
    burstRun: null,
    cameraLookLine: "",
    cameraZoomLens: false,
    castingRun: null,
    characterSheets: {},
    createdAt: now,
    directorBrief: "",
    directorChat: [],
    directorDurationSeconds: DIRECTOR_DEFAULT_DURATION_SECONDS,
    directorFrameUrls: [],
    directorRun: null,
    directorStoryIdeas: [],
    directorTakes: [],
    extraCharacters: [],
    id: threadId,
    propSheets: [],
    sceneBrief: "",
    sceneStillFileName: null,
    sceneStillImage: null,
    schemaVersion: 2,
    selectedVariantNumbers: [],
    selfieFileName: null,
    selfieImage: null,
    steeringNotes: "",
    title: DEFAULT_THREAD_TITLE,
    titleManuallyEdited: false,
    updatedAt: now,
  }
}

/**
 * Derives a concise, descriptive sidebar title from a thread's creative inputs and results.
 */
export function deriveThreadTitle(
  thread: Pick<
    CastingThread,
    "castingRun" | "sceneBrief" | "selfieFileName" | "steeringNotes"
  >
): string {
  if (thread.steeringNotes.trim()) {
    return truncateText(thread.steeringNotes, THREAD_TITLE_MAX_LENGTH)
  }

  if (thread.castingRun?.coherenceNote?.trim()) {
    return truncateText(
      thread.castingRun.coherenceNote,
      THREAD_TITLE_MAX_LENGTH
    )
  }

  if (thread.sceneBrief.trim()) {
    return truncateText(thread.sceneBrief, THREAD_TITLE_MAX_LENGTH)
  }

  if (thread.selfieFileName?.trim()) {
    const baseName = thread.selfieFileName.replace(/\.[^.]+$/, "")
    return truncateText(`Selfie · ${baseName}`, THREAD_TITLE_MAX_LENGTH)
  }

  return DEFAULT_THREAD_TITLE
}

/**
 * Deletes a thread record from IndexedDB by ID.
 */
export async function deleteThreadFromDb(id: string): Promise<void> {
  const db = await openCastingDatabase()
  const tx = db.transaction(THREADS_STORE, "readwrite")
  tx.objectStore(THREADS_STORE).delete(id)
  return transactionDone(tx, `Failed to delete thread ${id}.`)
}

/**
 * Reads the last active thread ID from the IndexedDB `meta` store.
 */
export async function getActiveThreadIdFromDb(): Promise<string | null> {
  const db = await openCastingDatabase()
  const store = db.transaction(META_STORE, "readonly").objectStore(META_STORE)
  const record: MetaRecord | undefined = await requestToPromise(
    store.get(ACTIVE_THREAD_META_KEY),
    "Failed to read activeThreadId from IndexedDB."
  )
  return record?.value ?? null
}

/**
 * Returns true if the thread has no uploaded media, prompts, or generated outputs yet.
 */
export function isThreadEmpty(thread: CastingThread): boolean {
  return (
    !thread.selfieImage &&
    !thread.steeringNotes.trim() &&
    !thread.castingRun &&
    !thread.sceneStillImage &&
    !thread.sceneBrief.trim() &&
    !thread.cameraLookLine.trim() &&
    thread.propSheets.length === 0 &&
    thread.extraCharacters.length === 0 &&
    !thread.burstRun &&
    !thread.directorRun &&
    Object.keys(thread.characterSheets).length === 0
  )
}

/**
 * Lists all saved threads from IndexedDB, migrating any v1 records to v2 and sorting by `updatedAt` descending.
 */
export async function listThreadsFromDb(): Promise<CastingThread[]> {
  const db = await openCastingDatabase()
  const store = db
    .transaction(THREADS_STORE, "readonly")
    .objectStore(THREADS_STORE)
  const records: LegacyOrV2ThreadRecord[] | undefined = await requestToPromise(
    store.getAll(),
    "Failed to list threads from IndexedDB."
  )
  return (records ?? [])
    .map((item) => migrateThreadRecord(item))
    .toSorted((a, b) => b.updatedAt - a.updatedAt)
}

/**
 * Upserts a `CastingThread` record in IndexedDB.
 */
export async function saveThreadToDb(thread: CastingThread): Promise<void> {
  const db = await openCastingDatabase()
  const tx = db.transaction(THREADS_STORE, "readwrite")
  tx.objectStore(THREADS_STORE).put(thread)
  return transactionDone(tx, `Failed to save thread ${thread.id}.`)
}

/**
 * Persists the currently active thread ID in the IndexedDB `meta` store.
 */
export async function setActiveThreadIdInDb(id: string): Promise<void> {
  const db = await openCastingDatabase()
  const tx = db.transaction(META_STORE, "readwrite")
  tx.objectStore(META_STORE).put({
    key: ACTIVE_THREAD_META_KEY,
    value: id,
  } satisfies MetaRecord)
  return transactionDone(tx, "Failed to save activeThreadId in IndexedDB.")
}
