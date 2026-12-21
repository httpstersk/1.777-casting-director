import {
  DEFAULT_BURST_VIDEO_RESOLUTION,
  DEFAULT_CASTING_VIVIDNESS,
  DEFAULT_DIRECTOR_TECHNIQUE,
  DEFAULT_ENABLED_BURST_IDS,
  DEFAULT_VIDEO_SHEET_RESOLUTION,
  DIRECTOR_DEFAULT_DURATION_SECONDS,
} from "@/lib/pipeline/constants"
import { truncateText } from "@/lib/utils"

import { type CastingThread, DEFAULT_THREAD_TITLE } from "./thread-types"
import {
  migrateThreadRecord,
  type LegacyOrV2ThreadRecord,
} from "./migrate-thread"

const DB_NAME = "1777-casting-director-db"
const DB_VERSION = 1
const THREADS_STORE = "threads"
const META_STORE = "meta"
const ACTIVE_THREAD_META_KEY = "activeThreadId"
/** Maximum length for a sidebar thread title derived from free-form text. */
const THREAD_TITLE_MAX_LENGTH = 42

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

const databaseByFactory = new WeakMap<IDBFactory, Promise<IDBDatabase>>()

function openCastingDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(
      new Error("IndexedDB is not available in this environment.")
    )
  }

  const factory = indexedDB
  const cached = databaseByFactory.get(factory)
  if (cached) return cached

  const opening = openDatabase(factory).catch((error: unknown) => {
    databaseByFactory.delete(factory)
    throw error
  })
  databaseByFactory.set(factory, opening)
  return opening
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  const request = factory.open(DB_NAME, DB_VERSION)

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

function walkCollectGeneratedUrls(value: unknown, out: Set<string>): void {
  if (typeof value === "string") {
    if (value.startsWith("/generated/")) out.add(value)
    return
  }
  if (!value || typeof value !== "object") return
  if (Array.isArray(value)) {
    for (const item of value) walkCollectGeneratedUrls(item, out)
    return
  }
  for (const entry of Object.values(value)) {
    walkCollectGeneratedUrls(entry, out)
  }
}

/**
 * Collects all `/generated/...` local filesystem paths referenced anywhere in a thread.
 */
export function collectThreadMediaUrls(thread: CastingThread): string[] {
  const urls = new Set<string>()
  walkCollectGeneratedUrls(thread, urls)
  return [...urls]
}

/** Formats `date` in local time as `YYYY-MM-DD-HHmmss`. */
function formatThreadTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `${day}-${time}`
}

// Only ID issuance retains state; formatting and collision checks take explicit inputs.
const threadIdIssuer = { last: { base: "", sequence: 0 } }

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
  const sequence =
    base === threadIdIssuer.last.base ? threadIdIssuer.last.sequence + 1 : 0
  threadIdIssuer.last = { base, sequence }
  return sequence === 0 ? base : `${base}-${sequence}`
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

  const candidates = Array.from(
    { length: takenIds.size },
    (_, index) => `${base}-${index + 1}`
  )
  return candidates.find((id) => !takenIds.has(id))!
}

/**
 * Returns a copy of the thread with `id` set to `newId` and every
 * `/generated/<oldId>/...` media URL rewritten to `/generated/<newId>/...`.
 */
function walkRebaseGeneratedUrls<T>(
  value: T,
  oldPrefix: string,
  newPrefix: string
): T {
  if (typeof value === "string") {
    return (
      value.startsWith(oldPrefix)
        ? `${newPrefix}${value.slice(oldPrefix.length)}`
        : value
    ) as T
  }
  if (!value || typeof value !== "object") return value
  if (Array.isArray(value)) {
    return value.map((item) =>
      walkRebaseGeneratedUrls(item, oldPrefix, newPrefix)
    ) as T
  }
  const out: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value)) {
    out[key] = walkRebaseGeneratedUrls(entry, oldPrefix, newPrefix)
  }
  return out as T
}

export function rebaseThreadMediaUrls(
  thread: CastingThread,
  oldId: string,
  newId: string
): CastingThread {
  const oldPrefix = `/generated/${oldId}/`
  const newPrefix = `/generated/${newId}/`
  const rebased = walkRebaseGeneratedUrls(thread, oldPrefix, newPrefix)
  return { ...rebased, id: newId }
}

/**
 * Creates a fresh default `CastingThread` instance.
 */
export function createEmptyThread(id?: string): CastingThread {
  const now = Date.now()
  const threadId = id ?? createReadableThreadId(new Date(now))

  return {
    burstResolution: DEFAULT_BURST_VIDEO_RESOLUTION,
    burstRun: null,
    cameraLookLine: "",
    castingRun: null,
    castingVividness: DEFAULT_CASTING_VIVIDNESS,
    characterPerformanceNotes: {},
    characterSheets: {},
    characterVideoSheets: {},
    characterVoiceAccents: {},
    characterVoices: {},
    createdAt: now,
    directorBrief: "",
    directorChat: [],
    directorDurationSeconds: DIRECTOR_DEFAULT_DURATION_SECONDS,
    directorFrameUrls: [],
    directorRun: null,
    directorTakes: [],
    directorTechnique: DEFAULT_DIRECTOR_TECHNIQUE,
    enabledBurstIds: [...DEFAULT_ENABLED_BURST_IDS],
    extraCharacters: [],
    id: threadId,
    previz: null,
    previzHighFidelity: false,
    propSheets: [],
    sceneBrief: "",
    sceneDirectorNotes: "",
    sceneImages: [],
    sceneStillFileName: null,
    sceneStillImage: null,
    sceneStyleBlend: "",
    sceneStyleRoles: [],
    schemaVersion: 2,
    selectedVariantNumbers: [],
    shotList: [],
    selfieFileName: null,
    selfieImage: null,
    selfieImages: [],
    sheetInheritSceneLighting: false,
    steeringNotes: "",
    title: DEFAULT_THREAD_TITLE,
    titleManuallyEdited: false,
    updatedAt: now,
    uploadedCharacterSheets: [],
    videoSheetResolution: DEFAULT_VIDEO_SHEET_RESOLUTION,
    voiceAuditions: {},
    wardrobeImages: [],
    wardrobeNotes: "",
  }
}

/**
 * Derives a concise, descriptive sidebar title from a thread's creative inputs and results.
 */
export function deriveThreadTitle(
  thread: Pick<
    CastingThread,
    | "castingRun"
    | "sceneBrief"
    | "selfieFileName"
    | "steeringNotes"
    | "uploadedCharacterSheets"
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

  const firstUploadedSheet = thread.uploadedCharacterSheets[0]
  if (firstUploadedSheet) {
    const label =
      firstUploadedSheet.label.trim() ||
      firstUploadedSheet.fileName.replace(/\.[^.]+$/, "").trim()
    if (label) {
      return truncateText(`Sheet · ${label}`, THREAD_TITLE_MAX_LENGTH)
    }
  }

  return DEFAULT_THREAD_TITLE
}

const threadWriteQueues = new Map<string, Promise<void>>()

/**
 * Serializes IndexedDB mutations per thread ID so debounced active-thread saves,
 * background `writeThreadField` saves, and deletions never interleave out of order.
 */
function enqueueThreadDbOp(
  threadId: string,
  operation: () => Promise<void>
): Promise<void> {
  const previous = threadWriteQueues.get(threadId) ?? Promise.resolve()
  const next = previous.catch(() => undefined).then(operation)
  threadWriteQueues.set(threadId, next)
  void next
    .finally(() => {
      if (threadWriteQueues.get(threadId) === next) {
        threadWriteQueues.delete(threadId)
      }
    })
    .catch(() => undefined)
  return next
}

/**
 * Deletes a thread record from IndexedDB by ID.
 */
export function deleteThreadFromDb(id: string): Promise<void> {
  return enqueueThreadDbOp(id, async () => {
    const db = await openCastingDatabase()
    const tx = db.transaction(THREADS_STORE, "readwrite")
    tx.objectStore(THREADS_STORE).delete(id)
    return transactionDone(tx, `Failed to delete thread ${id}.`)
  })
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
    (thread.selfieImages?.length ?? 0) === 0 &&
    thread.wardrobeImages.length === 0 &&
    !thread.wardrobeNotes.trim() &&
    !thread.steeringNotes.trim() &&
    !thread.castingRun &&
    !thread.sceneStillImage &&
    (thread.sceneImages?.length ?? 0) === 0 &&
    !thread.sceneBrief.trim() &&
    !(thread.sceneDirectorNotes ?? "").trim() &&
    !(thread.sceneStyleBlend ?? "").trim() &&
    !thread.cameraLookLine.trim() &&
    thread.propSheets.length === 0 &&
    !thread.previz &&
    thread.extraCharacters.length === 0 &&
    thread.uploadedCharacterSheets.length === 0 &&
    !thread.burstRun &&
    !thread.directorRun &&
    thread.shotList.length === 0 &&
    Object.keys(thread.characterSheets).length === 0 &&
    Object.keys(thread.characterVideoSheets).length === 0 &&
    Object.keys(thread.voiceAuditions).length === 0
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
export function saveThreadToDb(thread: CastingThread): Promise<void> {
  return enqueueThreadDbOp(thread.id, async () => {
    const db = await openCastingDatabase()
    const tx = db.transaction(THREADS_STORE, "readwrite")
    tx.objectStore(THREADS_STORE).put(thread)
    return transactionDone(tx, `Failed to save thread ${thread.id}.`)
  })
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

export { type CastingThread, DEFAULT_THREAD_TITLE, migrateThreadRecord }
