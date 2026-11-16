import { DIRECTOR_DEFAULT_DURATION_SECONDS } from "@/lib/pipeline/constants"
import type { CharacterSheetResult, CharacterVoice } from "@/lib/pipeline/types"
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
  if (thread.previz?.snapshotUrl?.startsWith("/generated/")) {
    urls.push(thread.previz.snapshotUrl)
  }
  for (const asset of thread.previz?.assets ?? []) {
    if (asset.modelUrl?.startsWith("/generated/")) {
      urls.push(asset.modelUrl)
    }
  }
  for (const view of thread.world?.views ?? []) {
    if (view.url.startsWith("/generated/")) urls.push(view.url)
  }
  if (thread.world?.splatUrl?.startsWith("/generated/")) {
    urls.push(thread.world.splatUrl)
  }
  if (thread.world?.meshUrl?.startsWith("/generated/")) {
    urls.push(thread.world.meshUrl)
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

  for (const voice of Object.values(thread.characterVoices)) {
    if (voice.audioUrl.startsWith("/generated/")) urls.push(voice.audioUrl)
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

  const characterVoices: Record<number, CharacterVoice> = {}
  for (const [key, voice] of Object.entries(thread.characterVoices)) {
    characterVoices[Number(key)] = {
      ...voice,
      audioUrl: rebase(voice.audioUrl),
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
    characterVoices,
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
    previz: thread.previz && {
      ...thread.previz,
      assets: thread.previz.assets.map((asset) => ({
        ...asset,
        modelUrl: rebase(asset.modelUrl),
        sourceImageUrl: rebase(asset.sourceImageUrl),
      })),
      snapshotUrl: rebase(thread.previz.snapshotUrl),
    },
    propSheets: thread.propSheets.map((prop) => ({
      ...prop,
      imageUrl: rebase(prop.imageUrl),
    })),
    sceneStillImage: rebase(thread.sceneStillImage),
    selfieImage: rebase(thread.selfieImage),
    world: thread.world && {
      ...thread.world,
      meshUrl: rebase(thread.world.meshUrl),
      sceneStillUrl: rebase(thread.world.sceneStillUrl),
      splatUrl: rebase(thread.world.splatUrl),
      views: thread.world.views.map((view) => ({
        ...view,
        url: rebase(view.url),
      })),
    },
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
    castingRun: null,
    characterSheets: {},
    characterVoices: {},
    createdAt: now,
    directorBrief: "",
    directorChat: [],
    directorDurationSeconds: DIRECTOR_DEFAULT_DURATION_SECONDS,
    directorFrameUrls: [],
    directorRun: null,
    directorTakes: [],
    extraCharacters: [],
    id: threadId,
    previz: null,
    previzHighFidelity: false,
    propSheets: [],
    sceneBrief: "",
    sceneStillFileName: null,
    sceneStillImage: null,
    schemaVersion: 2,
    selectedVariantNumbers: [],
    shotList: [],
    selfieFileName: null,
    selfieImage: null,
    steeringNotes: "",
    title: DEFAULT_THREAD_TITLE,
    titleManuallyEdited: false,
    updatedAt: now,
    world: null,
    worldMatchStill: true,
    worldRefined: false,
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
    !thread.previz &&
    !thread.world &&
    thread.extraCharacters.length === 0 &&
    !thread.burstRun &&
    !thread.directorRun &&
    thread.shotList.length === 0 &&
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

export { type CastingThread, DEFAULT_THREAD_TITLE, migrateThreadRecord }
