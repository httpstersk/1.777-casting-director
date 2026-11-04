import type {
  BurstRun,
  BurstVideoResultItem,
  CastingRun,
  CharacterSheetResult,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"

const DB_NAME = "1777-casting-director-db"
const DB_VERSION = 1
const THREADS_STORE = "threads"
const META_STORE = "meta"
const ACTIVE_THREAD_META_KEY = "activeThreadId"

/** Default title assigned to a newly created casting thread. */
export const DEFAULT_THREAD_TITLE = "Untitled Casting"

/** Persisted generation thread stored in IndexedDB (`threads` object store, schema v2). */
export interface CastingThread {
  /** Progressive or completed Burst Shooting Director run (`Burst A`–`Burst F`). */
  burstRun: BurstRun | null
  /** Progressive or completed Face Variation Casting Director run (10 variants). */
  castingRun: CastingRun | null
  /** Completed 16:9 Three-Panel Body Composite character sheets keyed by 1-based `variantNumber`. */
  characterSheets: Record<number, CharacterSheetResult>
  /** Epoch milliseconds when this thread was first created. */
  createdAt: number
  /** Unique thread UUID. */
  id: string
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
    blockingDiagram: string
    bursts: LegacyV1Burst[]
    runOrder: string
    sceneLock: string
  } | null
  burstRun?: BurstRun | null
  castingResult?: {
    coherenceNote: string
    identityAnchor: string
    referenceRead: string
    variants: LegacyV1Variant[]
  } | null
  castingRun?: CastingRun | null
  characterSheets?: Record<number, CharacterSheetResult>
  createdAt?: number
  id: string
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

let dbPromise: Promise<IDBDatabase> | null = null

function openCastingDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(
      new Error("IndexedDB is not available in this environment.")
    )
  }

  if (dbPromise) {
    return dbPromise
  }

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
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

    request.onsuccess = () => {
      resolve(request.result)
    }

    request.onerror = () => {
      dbPromise = null
      reject(
        request.error ?? new Error("Failed to open IndexedDB casting database.")
      )
    }
  })

  return dbPromise
}

function truncateTitle(text: string, maxLength = 42): string {
  const cleaned = text.replace(/\s+/g, " ").trim()
  if (cleaned.length <= maxLength) return cleaned
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`
}

function sanitizeRestoredVariant(item: LegacyV1Variant): FaceVariantResultItem {
  const isReady =
    (item.status === "ready" || item.success === true) && Boolean(item.imageUrl)

  if (isReady) {
    return {
      imageUrl: item.imageUrl,
      label: item.label,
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
    label: item.label,
    prompt: item.prompt,
    status: "error",
    transformation: item.transformation,
    variantNumber: item.variantNumber,
    wardrobe: item.wardrobe,
  }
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
      blockingDiagram: raw.burstRun.blockingDiagram,
      bursts,
      error:
        raw.burstRun.status === "error"
          ? raw.burstRun.error
          : !hasBursts && raw.burstRun.status !== "done"
            ? "Burst shooting run was interrupted."
            : undefined,
      inputs: raw.burstRun.inputs,
      runOrder: raw.burstRun.runOrder,
      sceneLock: raw.burstRun.sceneLock,
      status: hasBursts ? "done" : "error",
    }
  } else if (raw.burstResult) {
    burstRun = {
      blockingDiagram: raw.burstResult.blockingDiagram,
      bursts: raw.burstResult.bursts.map((b) => sanitizeRestoredBurst(b)),
      runOrder: raw.burstResult.runOrder,
      sceneLock: raw.burstResult.sceneLock,
      status: "done",
    }
  }

  return {
    burstRun,
    castingRun,
    characterSheets: raw.characterSheets ?? {},
    createdAt: raw.createdAt ?? now,
    id: raw.id,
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
  }

  return Array.from(new Set(urls))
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
  const date = typeof dateInput === "number" ? new Date(dateInput) : dateInput
  const pad = (n: number) => String(n).padStart(2, "0")
  const yyyy = date.getFullYear()
  const mm = pad(date.getMonth() + 1)
  const dd = pad(date.getDate())
  const hh = pad(date.getHours())
  const min = pad(date.getMinutes())
  const ss = pad(date.getSeconds())

  const base = `${yyyy}-${mm}-${dd}-${hh}${min}${ss}`
  if (base === lastTimestampPrefix) {
    lastSequence += 1
    return `${base}-${lastSequence}`
  }

  lastTimestampPrefix = base
  lastSequence = 0
  return base
}

/**
 * Creates a fresh default `CastingThread` instance.
 */
export function createEmptyThread(id?: string): CastingThread {
  const now = Date.now()
  const threadId = id ?? createReadableThreadId(new Date(now))

  return {
    burstRun: null,
    castingRun: null,
    characterSheets: {},
    createdAt: now,
    id: threadId,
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
    | "castingRun"
    | "sceneBrief"
    | "selectedVariantNumbers"
    | "selfieFileName"
    | "steeringNotes"
  >
): string {
  if (thread.castingRun && thread.selectedVariantNumbers.length > 0) {
    const selectedSet = new Set(thread.selectedVariantNumbers)
    const selectedLabels = thread.castingRun.variants
      .filter((v) => selectedSet.has(v.variantNumber))
      .map((v) => v.label)

    if (selectedLabels.length === 1 && selectedLabels[0]) {
      return truncateTitle(selectedLabels[0])
    }
    if (selectedLabels.length > 1 && selectedLabels[0]) {
      return truncateTitle(`${selectedLabels[0]} +${selectedLabels.length - 1}`)
    }
  }

  if (thread.steeringNotes.trim()) {
    return truncateTitle(thread.steeringNotes)
  }

  if (thread.castingRun?.coherenceNote?.trim()) {
    return truncateTitle(thread.castingRun.coherenceNote)
  }

  if (thread.sceneBrief.trim()) {
    return truncateTitle(thread.sceneBrief)
  }

  if (thread.selfieFileName?.trim()) {
    const baseName = thread.selfieFileName.replace(/\.[^.]+$/, "")
    return truncateTitle(`Selfie · ${baseName}`)
  }

  return DEFAULT_THREAD_TITLE
}

/**
 * Deletes a thread record from IndexedDB by ID.
 */
export async function deleteThreadFromDb(id: string): Promise<void> {
  const db = await openCastingDatabase()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(THREADS_STORE, "readwrite")
    const store = tx.objectStore(THREADS_STORE)
    store.delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () =>
      reject(tx.error ?? new Error(`Failed to delete thread ${id}.`))
  })
}

/**
 * Reads the last active thread ID from the IndexedDB `meta` store.
 */
export async function getActiveThreadIdFromDb(): Promise<string | null> {
  const db = await openCastingDatabase()
  return new Promise<string | null>((resolve, reject) => {
    const tx = db.transaction(META_STORE, "readonly")
    const store = tx.objectStore(META_STORE)
    const req = store.get(ACTIVE_THREAD_META_KEY)
    req.onsuccess = () => {
      const record = req.result as MetaRecord | undefined
      resolve(record?.value ?? null)
    }
    req.onerror = () =>
      reject(
        req.error ?? new Error("Failed to read activeThreadId from IndexedDB.")
      )
  })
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
    !thread.burstRun &&
    Object.keys(thread.characterSheets).length === 0
  )
}

/**
 * Lists all saved threads from IndexedDB, migrating any v1 records to v2 and sorting by `updatedAt` descending.
 */
export async function listThreadsFromDb(): Promise<CastingThread[]> {
  const db = await openCastingDatabase()
  return new Promise<CastingThread[]>((resolve, reject) => {
    const tx = db.transaction(THREADS_STORE, "readonly")
    const store = tx.objectStore(THREADS_STORE)
    const req = store.getAll()
    req.onsuccess = () => {
      const records = (req.result as LegacyOrV2ThreadRecord[] | undefined) ?? []
      const normalized = records
        .map((item) => migrateThreadRecord(item))
        .sort((a, b) => b.updatedAt - a.updatedAt)
      resolve(normalized)
    }
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to list threads from IndexedDB."))
  })
}

/**
 * Upserts a `CastingThread` record in IndexedDB.
 */
export async function saveThreadToDb(thread: CastingThread): Promise<void> {
  const db = await openCastingDatabase()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(THREADS_STORE, "readwrite")
    const store = tx.objectStore(THREADS_STORE)
    store.put(thread)
    tx.oncomplete = () => resolve()
    tx.onerror = () =>
      reject(tx.error ?? new Error(`Failed to save thread ${thread.id}.`))
  })
}

/**
 * Persists the currently active thread ID in the IndexedDB `meta` store.
 */
export async function setActiveThreadIdInDb(id: string): Promise<void> {
  const db = await openCastingDatabase()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(META_STORE, "readwrite")
    const store = tx.objectStore(META_STORE)
    store.put({ key: ACTIVE_THREAD_META_KEY, value: id } satisfies MetaRecord)
    tx.oncomplete = () => resolve()
    tx.onerror = () =>
      reject(
        tx.error ?? new Error("Failed to save activeThreadId in IndexedDB.")
      )
  })
}
