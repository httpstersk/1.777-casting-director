"use client"

import { useQueryClient } from "@tanstack/react-query"
import { atom, getDefaultStore } from "jotai"
import { useEffect, useEffectEvent, useRef } from "react"

import {
  castingQueryKeys,
  deleteUploadedAndGeneratedMedia,
  renameThreadMediaFolder,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstResolutionAtom,
  burstRunAtom,
  cameraLookLineAtom,
  canvasFocusRequestAtom,
  type CanvasStepId,
  castingRunAtom,
  castingVividnessAtom,
  characterPerformanceNotesAtom,
  characterSheetsRecordAtom,
  characterVideoSheetsAtom,
  characterVoiceAccentsAtom,
  characterVoicesAtom,
  characterVoiceUploadsAtom,
  directCastModeAtom,
  directorBriefAtom,
  directorChatAtom,
  directorDurationAtom,
  directorFrameUrlsAtom,
  directorRunAtom,
  directorTakesAtom,
  directorTechniqueAtom,
  enabledBurstIdsAtom,
  extraCharactersAtom,
  isThreadsHydratedAtom,
  previzAtom,
  previzHighFidelityAtom,
  propSheetsAtom,
  requestCanvasFocusAtom,
  sceneBriefAtom,
  sceneDirectorNotesAtom,
  sceneImagesAtom,
  sceneStillFileNameAtom,
  sceneStyleBlendAtom,
  sceneStyleRolesAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImagesAtom,
  sheetInheritSceneLightingAtom,
  shotListAtom,
  steeringNotesAtom,
  threadsListAtom,
  uploadedCharacterSheetsAtom,
  videoSheetResolutionAtom,
  voiceAuditionsAtom,
  wardrobeImagesAtom,
  wardrobeNotesAtom,
} from "@/lib/atoms"
import { briefDisablesStoryboard } from "@/lib/pipeline/shot-slots"
import { isPrevizBuilding } from "@/lib/previz/machine"
import { interruptPreviz } from "@/lib/previz/state"
import { hasLiveThreadJobs } from "@/lib/runs"
import {
  type CastingThread,
  collectThreadMediaUrls,
  createEmptyThread,
  createUniqueReadableThreadId,
  DEFAULT_THREAD_TITLE,
  deleteThreadFromDb,
  deriveThreadTitle,
  getActiveThreadIdFromDb,
  isReadableThreadId,
  isThreadEmpty,
  listThreadsFromDb,
  rebaseThreadMediaUrls,
  restoreInterruptedThreadRuns,
  saveThreadToDb,
  setActiveThreadIdInDb,
} from "@/lib/storage"

import { useMountEffect } from "./use-mount-effect"

const AUTO_SAVE_DEBOUNCE_MS = 400
const THREAD_SAVE_RETRY_DELAY_MS = 2_000

/** Options passed to {@link useCastingThreads}. */
export interface UseCastingThreadsOptions {
  /** Aborts every in-flight media run and build belonging to a thread (thread reset or delete). */
  abortThreadRuns: (threadId: string) => void
  /** Aborts any in-flight scene still camera analysis. */
  cancelCameraReport: () => void
  /** Aborts any in-flight Step 9 shot list draft. */
  cancelShotList: () => void
  /** Aborts any in-flight Step 1 wardrobe image analysis. */
  cancelWardrobeAnalysis: () => void
  /** Stops the Epic Director's reply and clears the unsent chat state of the previous thread. */
  resetDirectorChat: () => void
}

/**
 * Pure, comparable snapshot of the studio atoms that should trigger an
 * auto-save, deliberately excluding bookkeeping fields (`createdAt`, `title`,
 * `titleManuallyEdited`, `updatedAt`).
 */
type ThreadContentSignature = Pick<
  CastingThread,
  | "burstResolution"
  | "burstRun"
  | "cameraLookLine"
  | "castingRun"
  | "castingVividness"
  | "characterPerformanceNotes"
  | "characterSheets"
  | "characterVideoSheets"
  | "characterVoiceAccents"
  | "characterVoices"
  | "directorBrief"
  | "directorChat"
  | "directorDurationSeconds"
  | "directorFrameUrls"
  | "directorRun"
  | "directorTakes"
  | "directorTechnique"
  | "enabledBurstIds"
  | "extraCharacters"
  | "id"
  | "previz"
  | "previzHighFidelity"
  | "propSheets"
  | "sceneBrief"
  | "sceneDirectorNotes"
  | "sceneImages"
  | "sceneStillFileName"
  | "sceneStillImage"
  | "sceneStyleBlend"
  | "sceneStyleRoles"
  | "selectedVariantNumbers"
  | "selfieFileName"
  | "selfieImage"
  | "selfieImages"
  | "sheetInheritSceneLighting"
  | "shotList"
  | "steeringNotes"
  | "uploadedCharacterSheets"
  | "videoSheetResolution"
  | "voiceAuditions"
  | "wardrobeImages"
  | "wardrobeNotes"
>

const activeThreadContentAtom = atom<ThreadContentSignature>((get) => {
  const selfieImages = get(selfieImagesAtom)
  const sceneImages = get(sceneImagesAtom)
  return {
    burstResolution: get(burstResolutionAtom),
    burstRun: get(burstRunAtom),
    cameraLookLine: get(cameraLookLineAtom),
    castingRun: get(castingRunAtom),
    castingVividness: get(castingVividnessAtom),
    characterPerformanceNotes: get(characterPerformanceNotesAtom),
    characterSheets: get(characterSheetsRecordAtom),
    characterVideoSheets: get(characterVideoSheetsAtom),
    characterVoiceAccents: get(characterVoiceAccentsAtom),
    characterVoices: get(characterVoicesAtom),
    directorBrief: get(directorBriefAtom),
    directorChat: get(directorChatAtom),
    directorDurationSeconds: get(directorDurationAtom),
    directorFrameUrls: get(directorFrameUrlsAtom),
    directorRun: get(directorRunAtom),
    directorTakes: get(directorTakesAtom),
    directorTechnique: get(directorTechniqueAtom),
    enabledBurstIds: get(enabledBurstIdsAtom),
    extraCharacters: get(extraCharactersAtom),
    id: get(activeThreadIdAtom),
    previz: get(previzAtom),
    previzHighFidelity: get(previzHighFidelityAtom),
    propSheets: get(propSheetsAtom),
    sceneBrief: get(sceneBriefAtom),
    sceneDirectorNotes: get(sceneDirectorNotesAtom),
    sceneImages,
    sceneStillFileName: get(sceneStillFileNameAtom),
    sceneStillImage: sceneImages[0] ?? null,
    sceneStyleBlend: get(sceneStyleBlendAtom),
    sceneStyleRoles: get(sceneStyleRolesAtom),
    selectedVariantNumbers: get(selectedVariantNumbersAtom),
    selfieFileName: get(selfieFileNameAtom),
    selfieImage: selfieImages[0] ?? null,
    selfieImages,
    sheetInheritSceneLighting: get(sheetInheritSceneLightingAtom),
    shotList: get(shotListAtom),
    steeringNotes: get(steeringNotesAtom),
    uploadedCharacterSheets: get(uploadedCharacterSheetsAtom),
    videoSheetResolution: get(videoSheetResolutionAtom),
    voiceAuditions: get(voiceAuditionsAtom),
    wardrobeImages: get(wardrobeImagesAtom),
    wardrobeNotes: get(wardrobeNotesAtom),
  }
})

let lastSyncedThread: ThreadContentSignature | null = null
let pendingSaveTimer: ReturnType<typeof setTimeout> | null = null
const pendingThreadSaves = new Map<string, CastingThread>()
const threadSaveRetryTimers = new Map<string, ReturnType<typeof setTimeout>>()

function clearThreadSaveRetry(threadId: string): void {
  const timer = threadSaveRetryTimers.get(threadId)
  if (timer !== undefined) clearTimeout(timer)
  threadSaveRetryTimers.delete(threadId)
}

function cancelPendingThreadSave(): void {
  if (pendingSaveTimer !== null) {
    clearTimeout(pendingSaveTimer)
    pendingSaveTimer = null
  }
}

/**
 * True when every field that should trigger an auto-save is identical between
 * `synced` and `current`. Every field is replaced immutably so reference
 * equality matches exact changes.
 */
function isSameThreadContent(
  synced: ThreadContentSignature | null,
  current: ThreadContentSignature
): boolean {
  return (
    synced !== null &&
    (Object.keys(current) as (keyof ThreadContentSignature)[]).every(
      (key) => synced[key] === current[key]
    )
  )
}

function persistActiveThread(thread: CastingThread): void {
  void saveThreadToDb(thread)
    .then(() => {
      if (pendingThreadSaves.get(thread.id) !== thread) return
      pendingThreadSaves.delete(thread.id)
      clearThreadSaveRetry(thread.id)

      const store = getDefaultStore()
      if (
        store.get(activeThreadIdAtom) === thread.id &&
        isSameThreadContent(thread, store.get(activeThreadContentAtom))
      ) {
        lastSyncedThread = thread
      }
    })
    .catch(() => {
      if (pendingThreadSaves.get(thread.id) !== thread) return
      if (threadSaveRetryTimers.has(thread.id)) return

      threadSaveRetryTimers.set(
        thread.id,
        setTimeout(() => {
          threadSaveRetryTimers.delete(thread.id)
          if (pendingThreadSaves.get(thread.id) === thread) {
            persistActiveThread(thread)
          }
        }, THREAD_SAVE_RETRY_DELAY_MS)
      )
    })
}

function queueActiveThreadSave(thread: CastingThread): void {
  pendingThreadSaves.set(thread.id, thread)
  clearThreadSaveRetry(thread.id)
  persistActiveThread(thread)
}

/**
 * Persists any pending edits to the active thread immediately and cancels the
 * debounce timer. Safe to call on thread switches, `pagehide`, and tab hide.
 */
function flushPendingThreadSave(): void {
  cancelPendingThreadSave()
  const store = getDefaultStore()
  if (!store.get(isThreadsHydratedAtom)) return

  const current = store.get(activeThreadContentAtom)
  if (isSameThreadContent(lastSyncedThread, current)) return

  const existing = store
    .get(threadsListAtom)
    .find((item) => item.id === current.id)
  const now = Date.now()
  const nextThread: CastingThread = {
    ...current,
    createdAt: existing?.createdAt ?? now,
    schemaVersion: 2,
    title: existing?.titleManuallyEdited
      ? existing.title
      : deriveThreadTitle(current),
    titleManuallyEdited: existing?.titleManuallyEdited ?? false,
    updatedAt: now,
  }

  store.set(threadsListAtom, (prev) => {
    if (prev[0]?.id === nextThread.id) {
      const next = [...prev]
      next[0] = nextThread
      return next
    }
    const others = prev.filter((item) => item.id !== nextThread.id)
    return [nextThread, ...others].toSorted((a, b) => b.updatedAt - a.updatedAt)
  })

  queueActiveThreadSave(nextThread)
}

/**
 * Childless bridge that owns the 37+ active-thread auto-save subscriptions via
 * `store.sub` so typing or streaming never triggers a React re-render to reset
 * the debounce timer.
 */
export function ThreadPersistenceBridge() {
  useMountEffect(() => {
    const store = getDefaultStore()

    function scheduleAutoSave() {
      if (!store.get(isThreadsHydratedAtom)) return
      const activeThreadContent = store.get(activeThreadContentAtom)
      if (isSameThreadContent(lastSyncedThread, activeThreadContent)) {
        cancelPendingThreadSave()
        return
      }
      cancelPendingThreadSave()
      pendingSaveTimer = setTimeout(
        flushPendingThreadSave,
        AUTO_SAVE_DEBOUNCE_MS
      )
    }

    const unsubHydrated = store.sub(isThreadsHydratedAtom, scheduleAutoSave)
    const unsubContent = store.sub(activeThreadContentAtom, scheduleAutoSave)

    function onVisibilityChange() {
      if (document.visibilityState === "hidden") flushPendingThreadSave()
    }
    window.addEventListener("pagehide", flushPendingThreadSave)
    document.addEventListener("visibilitychange", onVisibilityChange)
    return () => {
      unsubHydrated()
      unsubContent()
      cancelPendingThreadSave()
      window.removeEventListener("pagehide", flushPendingThreadSave)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  })

  return null
}

function getFurthestThreadStep(thread: CastingThread): CanvasStepId {
  if (thread.directorRun) return "director"
  if (
    thread.shotList.length > 0 &&
    !briefDisablesStoryboard(thread.directorBrief)
  ) {
    return "shotList"
  }
  if (thread.burstRun) return "bursts"
  if (thread.previz) return "previz"
  if (thread.sceneStillImage || thread.sceneBrief.trim()) return "scene"
  if (
    Object.keys(thread.characterVideoSheets).length > 0 ||
    Object.keys(thread.voiceAuditions).length > 0
  ) {
    return "videoSheets"
  }
  if (
    thread.selectedVariantNumbers.length > 0 ||
    thread.extraCharacters.length > 0 ||
    thread.uploadedCharacterSheets.length > 0
  ) {
    return "sheets"
  }
  if (thread.castingRun) return "casting"
  if (thread.propSheets.length > 0) return "props"
  return "reference"
}

/**
 * Migrates legacy (e.g. UUID) thread IDs to `YYYY-MM-DD-HHmmss`, renaming each
 * thread's `public/generated/<id>/` folder and rewriting its stored media URLs.
 * Threads whose folder rename fails are kept unchanged.
 */
async function migrateLegacyThreadIds(
  threads: CastingThread[],
  activeId: string | null
): Promise<{ activeId: string | null; threads: CastingThread[] }> {
  const takenIds = new Set(threads.map((thread) => thread.id))
  const migrated: CastingThread[] = []

  for (const thread of threads) {
    const next = await migrateLegacyThread(thread, takenIds)
    takenIds.add(next.id)
    migrated.push(next)
  }

  const activeIndex = threads.findIndex((thread) => thread.id === activeId)
  return { activeId: migrated[activeIndex]?.id ?? activeId, threads: migrated }
}

async function migrateLegacyThread(
  thread: CastingThread,
  takenIds: ReadonlySet<string>
): Promise<CastingThread> {
  if (isReadableThreadId(thread.id)) return thread
  const oldId = thread.id
  const newId = createUniqueReadableThreadId(thread.createdAt, takenIds)

  const move = await renameThreadMediaFolder({
    fromThreadId: oldId,
    toThreadId: newId,
  }).catch(() => null)
  if (!move) return thread

  try {
    const next = rebaseThreadMediaUrls(thread, oldId, newId)
    await saveThreadToDb(next)
    await deleteThreadFromDb(oldId)
    return next
  } catch {
    if (move.renamed) {
      await renameThreadMediaFolder({
        fromThreadId: newId,
        toThreadId: oldId,
      }).catch(() => undefined)
    }
    return thread
  }
}

/** Loads all threads from IndexedDB and migrates any legacy UUID thread IDs. */
async function loadStoredThreads(): Promise<{
  activeId: string | null
  threads: CastingThread[]
}> {
  const [storedThreads, storedActiveId] = await Promise.all([
    listThreadsFromDb(),
    getActiveThreadIdFromDb(),
  ])
  return migrateLegacyThreadIds(storedThreads, storedActiveId)
}

/** Picks the saved active thread, falling back to the most recently updated one. */
function pickInitialThread(
  threads: CastingThread[],
  activeId: string | null
): CastingThread {
  return threads.find((item) => item.id === activeId) ?? threads[0]!
}

/** URLs used only by `target` and by none of `others`, safe to delete from disk. */
function collectOrphanedMediaUrls(
  target: CastingThread,
  others: readonly CastingThread[]
): string[] {
  const usedByOthers = new Set(others.flatMap(collectThreadMediaUrls))
  return [...new Set(collectThreadMediaUrls(target)).difference(usedByOthers)]
}

/**
 * Manages multi-thread studio history backed by IndexedDB (`1777-casting-director-db`)
 * and cleans up local filesystem media (`public/generated/`) when threads are deleted or reset.
 *
 * Holds zero reactive atom subscriptions so callers (like `CastingStudioRoot`)
 * never re-render when studio atoms or thread lists change. Mount
 * {@link ThreadPersistenceBridge} once alongside it for debounced auto-save.
 */
export function useCastingThreads({
  abortThreadRuns,
  cancelCameraReport,
  cancelShotList,
  cancelWardrobeAnalysis,
  resetDirectorChat,
}: UseCastingThreadsOptions) {
  const queryClient = useQueryClient()
  const hasInitializedRef = useRef(false)

  function applyThreadToStudio(
    savedThread: CastingThread,
    stepId: CanvasStepId = getFurthestThreadStep(savedThread)
  ) {
    cancelPendingThreadSave()
    lastSyncedThread = savedThread
    // A thread whose media jobs are still running in this session keeps its
    // live in-flight states; only detached work (after a page reload, or a
    // job that ended without settling) restores as retryable.
    const live = hasLiveThreadJobs(savedThread.id)
    const thread = live
      ? savedThread
      : restoreInterruptedThreadRuns(savedThread)

    // Media generation keeps running for the thread being left; only the
    // cheap advisory agents (chat reply, camera analysis, shot list draft)
    // are interrupted by the switch.
    resetDirectorChat()
    cancelCameraReport()
    cancelShotList()
    cancelWardrobeAnalysis()

    const store = getDefaultStore()
    store.set(characterVoiceUploadsAtom, {})
    store.set(activeThreadIdAtom, thread.id)
    store.set(
      selfieImagesAtom,
      thread.selfieImages && thread.selfieImages.length > 0
        ? thread.selfieImages
        : thread.selfieImage
          ? [thread.selfieImage]
          : Array.isArray(thread.selfieImages)
            ? thread.selfieImages
            : []
    )
    store.set(selfieFileNameAtom, thread.selfieFileName)
    store.set(steeringNotesAtom, thread.steeringNotes)
    store.set(castingVividnessAtom, thread.castingVividness)
    store.set(wardrobeImagesAtom, thread.wardrobeImages)
    store.set(wardrobeNotesAtom, thread.wardrobeNotes)
    store.set(castingRunAtom, thread.castingRun)
    store.set(selectedVariantNumbersAtom, thread.selectedVariantNumbers)
    store.set(characterSheetsRecordAtom, thread.characterSheets)
    store.set(
      sheetInheritSceneLightingAtom,
      thread.sheetInheritSceneLighting ?? false
    )
    store.set(characterVoicesAtom, thread.characterVoices)
    store.set(voiceAuditionsAtom, thread.voiceAuditions)
    store.set(characterVideoSheetsAtom, thread.characterVideoSheets)
    store.set(characterVoiceAccentsAtom, thread.characterVoiceAccents)
    store.set(characterPerformanceNotesAtom, thread.characterPerformanceNotes)
    store.set(videoSheetResolutionAtom, thread.videoSheetResolution)
    store.set(
      sceneImagesAtom,
      thread.sceneImages && thread.sceneImages.length > 0
        ? thread.sceneImages
        : thread.sceneStillImage
          ? [thread.sceneStillImage]
          : Array.isArray(thread.sceneImages)
            ? thread.sceneImages
            : []
    )
    store.set(sceneStillFileNameAtom, thread.sceneStillFileName)
    store.set(sceneBriefAtom, thread.sceneBrief)
    store.set(sceneDirectorNotesAtom, thread.sceneDirectorNotes ?? "")
    store.set(sceneStyleBlendAtom, thread.sceneStyleBlend ?? "")
    store.set(sceneStyleRolesAtom, thread.sceneStyleRoles ?? [])
    store.set(propSheetsAtom, thread.propSheets)
    store.set(
      previzAtom,
      !live && isPrevizBuilding(thread.previz)
        ? interruptPreviz(thread.previz)
        : thread.previz
    )
    store.set(previzHighFidelityAtom, thread.previzHighFidelity)
    store.set(burstResolutionAtom, thread.burstResolution)
    store.set(burstRunAtom, thread.burstRun)
    store.set(enabledBurstIdsAtom, thread.enabledBurstIds)
    store.set(directorRunAtom, thread.directorRun)
    store.set(directorTakesAtom, thread.directorTakes)
    store.set(directorChatAtom, thread.directorChat)
    store.set(directorBriefAtom, thread.directorBrief)
    store.set(cameraLookLineAtom, thread.cameraLookLine)
    store.set(directorDurationAtom, thread.directorDurationSeconds)
    store.set(directorTechniqueAtom, thread.directorTechnique ?? "auto")
    store.set(directorFrameUrlsAtom, thread.directorFrameUrls)
    store.set(extraCharactersAtom, thread.extraCharacters)
    store.set(uploadedCharacterSheetsAtom, thread.uploadedCharacterSheets)
    store.set(shotListAtom, thread.shotList)
    store.set(directCastModeAtom, thread.castingRun?.isDirectCast === true)
    store.set(requestCanvasFocusAtom, {
      reason: "user",
      stepId,
    })
  }

  // An Effect Event so the one-time hydration below always runs the latest
  // `applyThreadToStudio` without it becoming an effect dependency.
  const hydrateFromDb = useEffectEvent(async () => {
    const store = getDefaultStore()
    try {
      const { activeId: savedActiveId, threads: savedThreads } =
        await loadStoredThreads()

      if (savedThreads.length === 0) {
        const initialThread = createEmptyThread()
        await Promise.all([
          saveThreadToDb(initialThread),
          setActiveThreadIdInDb(initialThread.id),
        ])
        store.set(threadsListAtom, [initialThread])
        applyThreadToStudio(initialThread)
        store.set(isThreadsHydratedAtom, true)
        return
      }

      const targetThread = pickInitialThread(savedThreads, savedActiveId)

      store.set(threadsListAtom, savedThreads)
      applyThreadToStudio(targetThread)
      await setActiveThreadIdInDb(targetThread.id)
      store.set(isThreadsHydratedAtom, true)
    } catch {
      const fallbackThread = createEmptyThread()
      store.set(threadsListAtom, [fallbackThread])
      applyThreadToStudio(fallbackThread)
      store.set(isThreadsHydratedAtom, true)
    }
  })

  // Initial hydration from IndexedDB
  useEffect(() => {
    if (hasInitializedRef.current) return
    hasInitializedRef.current = true
    void hydrateFromDb()
  }, [])

  /**
   * Creates a new empty casting thread (or focuses the current thread if already empty).
   */
  function createNewThread() {
    flushPendingThreadSave()
    const store = getDefaultStore()
    const activeThreadId = store.get(activeThreadIdAtom)
    const currentThread = store
      .get(threadsListAtom)
      .find((item) => item.id === activeThreadId)
    if (currentThread && isThreadEmpty(currentThread)) {
      store.set(requestCanvasFocusAtom, {
        reason: "user",
        stepId: "reference",
      })
      return currentThread.id
    }

    const newThread = createEmptyThread()
    store.set(threadsListAtom, (prev) => [newThread, ...prev])
    applyThreadToStudio(newThread)
    void Promise.all([
      saveThreadToDb(newThread),
      setActiveThreadIdInDb(newThread.id),
    ]).catch(() => undefined)
    return newThread.id
  }

  /**
   * Switches the active studio workspace to an existing thread from the sidebar.
   */
  function selectThread(threadId: string) {
    const store = getDefaultStore()
    if (threadId === store.get(activeThreadIdAtom)) return
    flushPendingThreadSave()
    const target = store
      .get(threadsListAtom)
      .find((item) => item.id === threadId)
    if (!target) return

    applyThreadToStudio(target, store.get(canvasFocusRequestAtom)?.stepId)
    void setActiveThreadIdInDb(target.id).catch(() => undefined)
  }

  /**
   * Renames a thread in the sidebar and persists the custom title in IndexedDB.
   */
  function renameThread(threadId: string, nextTitle: string) {
    const store = getDefaultStore()
    const target = store
      .get(threadsListAtom)
      .find((item) => item.id === threadId)
    if (!target) return

    const trimmed = nextTitle.trim()
    const updated: CastingThread = {
      ...target,
      title: trimmed || DEFAULT_THREAD_TITLE,
      titleManuallyEdited: Boolean(trimmed),
      updatedAt: Date.now(),
    }

    store.set(threadsListAtom, (prev) =>
      prev
        .map((item) => (item.id === threadId ? updated : item))
        .toSorted((a, b) => b.updatedAt - a.updatedAt)
    )
    void saveThreadToDb(updated).catch(() => undefined)
  }

  /**
   * Deletes a thread from IndexedDB and removes its orphaned `/generated/...` media files from disk.
   */
  function deleteThread(threadId: string) {
    const store = getDefaultStore()
    const activeThreadId = store.get(activeThreadIdAtom)
    if (threadId === activeThreadId) {
      cancelPendingThreadSave()
    } else {
      flushPendingThreadSave()
    }
    pendingThreadSaves.delete(threadId)
    clearThreadSaveRetry(threadId)

    abortThreadRuns(threadId)
    const threadsList = store.get(threadsListAtom)
    const target = threadsList.find((item) => item.id === threadId)
    const remaining = threadsList.filter((item) => item.id !== threadId)

    if (target) {
      void deleteUploadedAndGeneratedMedia(
        collectOrphanedMediaUrls(target, remaining)
      ).catch(() => undefined)
    }

    queryClient.removeQueries({
      queryKey: castingQueryKeys.characterSheets(threadId),
    })
    void deleteThreadFromDb(threadId).catch(() => undefined)

    if (remaining.length === 0) {
      const freshThread = createEmptyThread()
      store.set(threadsListAtom, [freshThread])
      applyThreadToStudio(freshThread)
      void Promise.all([
        saveThreadToDb(freshThread),
        setActiveThreadIdInDb(freshThread.id),
      ]).catch(() => undefined)
      return
    }

    store.set(threadsListAtom, remaining)
    if (threadId === activeThreadId) {
      const nextActive = remaining[0]!
      applyThreadToStudio(nextActive, store.get(canvasFocusRequestAtom)?.stepId)
      void setActiveThreadIdInDb(nextActive.id).catch(() => undefined)
    }
  }

  /**
   * Resets the currently active thread back to a blank Step 1 state and cleans up its local media files.
   */
  function resetActiveThread() {
    cancelPendingThreadSave()
    const store = getDefaultStore()
    const activeThreadId = store.get(activeThreadIdAtom)
    pendingThreadSaves.delete(activeThreadId)
    clearThreadSaveRetry(activeThreadId)
    abortThreadRuns(activeThreadId)
    const threadsList = store.get(threadsListAtom)
    const current = threadsList.find((item) => item.id === activeThreadId)
    if (current) {
      const others = threadsList.filter((item) => item.id !== activeThreadId)
      void deleteUploadedAndGeneratedMedia(
        collectOrphanedMediaUrls(current, others)
      ).catch(() => undefined)
    }

    queryClient.removeQueries({
      queryKey: castingQueryKeys.characterSheets(activeThreadId),
    })

    const resetThread = createEmptyThread(activeThreadId)
    store.set(threadsListAtom, (prev) =>
      prev
        .map((item) => (item.id === activeThreadId ? resetThread : item))
        .toSorted((a, b) => b.updatedAt - a.updatedAt)
    )
    applyThreadToStudio(resetThread)
    void saveThreadToDb(resetThread).catch(() => undefined)
  }

  return {
    createNewThread,
    deleteThread,
    renameThread,
    resetActiveThread,
    selectThread,
  }
}
