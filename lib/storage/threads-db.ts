import type {
  BurstVideosBatchOutput,
  CharacterSheetResult,
  FaceVariantsBatchOutput,
  WorkflowStage,
} from "@/lib/pipeline/types"

const DB_NAME = "1777-casting-director-db"
const DB_VERSION = 1
const THREADS_STORE = "threads"
const META_STORE = "meta"
const ACTIVE_THREAD_META_KEY = "activeThreadId"

/** Default title assigned to a newly created casting thread. */
export const DEFAULT_THREAD_TITLE = "Untitled Casting"

/** Persisted generation thread stored in IndexedDB (`threads` object store). */
export interface CastingThread {
  /** Completed output from the Burst Shooting Director agent (`Burst A`–`Burst F`). */
  burstResult: BurstVideosBatchOutput | null
  /** Completed output from the Face Variation Casting Director agent (10 variants). */
  castingResult: FaceVariantsBatchOutput | null
  /** Completed 16:9 Three-Panel Body Composite character sheets keyed by 1-based `variantNumber`. */
  characterSheets: Record<number, CharacterSheetResult>
  /** Epoch milliseconds when this thread was first created. */
  createdAt: number
  /** Unique thread UUID. */
  id: string
  /** Optional user-provided scene brief for Step 4. */
  sceneBrief: string
  /** Filename of the uploaded 16:9 Scene Visual Still. */
  sceneStillFileName: string | null
  /** Local `/generated/uploads/...` URL or data URI of the uploaded 16:9 Scene Visual Still. */
  sceneStillImage: string | null
  /** Ordered list of 1-based variant numbers selected by the user in Step 3. */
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
  /** Active view stage in the 6-step casting and burst shooting studio. */
  workflowStage: WorkflowStage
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

  if (thread.castingResult) {
    for (const variant of thread.castingResult.variants) {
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

  if (thread.burstResult) {
    for (const burst of thread.burstResult.bursts) {
      if (burst.videoUrl?.startsWith("/generated/")) {
        urls.push(burst.videoUrl)
      }
    }
  }

  return Array.from(new Set(urls))
}

/**
 * Creates a fresh default `CastingThread` instance.
 */
export function createEmptyThread(id?: string): CastingThread {
  const now = Date.now()
  const threadId =
    id ??
    (typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `thread-${now}-${Math.random().toString(36).slice(2, 8)}`)

  return {
    burstResult: null,
    castingResult: null,
    characterSheets: {},
    createdAt: now,
    id: threadId,
    sceneBrief: "",
    sceneStillFileName: null,
    sceneStillImage: null,
    selectedVariantNumbers: [],
    selfieFileName: null,
    selfieImage: null,
    steeringNotes: "",
    title: DEFAULT_THREAD_TITLE,
    titleManuallyEdited: false,
    updatedAt: now,
    workflowStage: "selfie",
  }
}

/**
 * Derives a concise, descriptive sidebar title from a thread's creative inputs and results.
 */
export function deriveThreadTitle(
  thread: Pick<
    CastingThread,
    | "castingResult"
    | "sceneBrief"
    | "selectedVariantNumbers"
    | "selfieFileName"
    | "steeringNotes"
  >
): string {
  if (thread.castingResult && thread.selectedVariantNumbers.length > 0) {
    const selectedSet = new Set(thread.selectedVariantNumbers)
    const selectedLabels = thread.castingResult.variants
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

  if (thread.castingResult?.coherenceNote?.trim()) {
    return truncateTitle(thread.castingResult.coherenceNote)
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
    !thread.castingResult &&
    !thread.sceneStillImage &&
    !thread.sceneBrief.trim() &&
    !thread.burstResult &&
    Object.keys(thread.characterSheets).length === 0
  )
}

/**
 * Lists all saved threads from IndexedDB, sorted by `updatedAt` descending.
 */
export async function listThreadsFromDb(): Promise<CastingThread[]> {
  const db = await openCastingDatabase()
  return new Promise<CastingThread[]>((resolve, reject) => {
    const tx = db.transaction(THREADS_STORE, "readonly")
    const store = tx.objectStore(THREADS_STORE)
    const req = store.getAll()
    req.onsuccess = () => {
      const records = (req.result as CastingThread[] | undefined) ?? []
      const normalized = records
        .map((item) => ({
          ...item,
          characterSheets: item.characterSheets ?? {},
          selectedVariantNumbers: item.selectedVariantNumbers ?? [],
        }))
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
