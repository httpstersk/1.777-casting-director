"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { useEffect, useEffectEvent, useMemo, useRef } from "react"

import {
  castingQueryKeys,
  deleteUploadedAndGeneratedMedia,
  renameThreadMediaFolder,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  cameraLookLineAtom,
  canvasFocusRequestAtom,
  type CanvasStepId,
  castingRunAtom,
  characterSheetsRecordAtom,
  characterVoicesAtom,
  directCastModeAtom,
  directorBriefAtom,
  directorChatAtom,
  directorDurationAtom,
  directorFrameUrlsAtom,
  directorRunAtom,
  directorTakesAtom,
  extraCharactersAtom,
  isThreadsHydratedAtom,
  previzAtom,
  previzHighFidelityAtom,
  propSheetsAtom,
  requestCanvasFocusAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  shotListAtom,
  steeringNotesAtom,
  threadsListAtom,
  worldAtom,
  worldMatchStillAtom,
  worldRefinedAtom,
} from "@/lib/atoms"
import { interruptPreviz } from "@/lib/previz/state"
import { interruptWorld } from "@/lib/world/state"
import { briefDisablesStoryboard } from "@/lib/pipeline/shot-slots"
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
  saveThreadToDb,
  setActiveThreadIdInDb,
} from "@/lib/storage"

/** Options passed to {@link useCastingThreads}. */
export interface UseCastingThreadsOptions {
  /** Aborts any in-flight previz build. */
  cancelPreviz: () => void
  /** Aborts any in-flight Step 9 shot list draft. */
  cancelShotList: () => void
  /** Stops polling a World run locally. The Atlas task keeps running and resumes with its thread. */
  cancelWorld: () => void
  /** Resumes a World run saved mid-flight in the thread that was just opened. */
  resumeWorld: () => void
  /** Aborts any in-flight scene still camera analysis. */
  cancelCameraReport: () => void
  /** Aborts any in-flight Step 5 Burst Shooting Director stream. */
  resetBurstMutation: () => void
  /** Aborts any in-flight Step 2 Face Variation Casting Director stream. */
  resetCastingMutation: () => void
  /** Stops the Epic Director's reply and clears the unsent chat state of the previous thread. */
  resetDirectorChat: () => void
  /** Aborts any in-flight Step 10 Epic Director stream. */
  resetDirectorMutation: () => void
}

/**
 * Pure, comparable snapshot of the studio atoms that should trigger an
 * auto-save, deliberately excluding the bookkeeping fields (`createdAt`,
 * `title`, `titleManuallyEdited`, `updatedAt`) that only get computed once a
 * save is already known to be needed.
 */
type ThreadContentSignature = Pick<
  CastingThread,
  | "burstRun"
  | "cameraLookLine"
  | "castingRun"
  | "characterSheets"
  | "characterVoices"
  | "directorBrief"
  | "directorChat"
  | "directorDurationSeconds"
  | "directorFrameUrls"
  | "directorRun"
  | "directorTakes"
  | "extraCharacters"
  | "id"
  | "previz"
  | "previzHighFidelity"
  | "propSheets"
  | "sceneBrief"
  | "sceneStillFileName"
  | "sceneStillImage"
  | "selectedVariantNumbers"
  | "selfieFileName"
  | "selfieImage"
  | "shotList"
  | "steeringNotes"
  | "world"
  | "worldMatchStill"
  | "worldRefined"
>

/**
 * True when every field that should trigger an auto-save is identical between
 * `synced` (the thread content last loaded from or written to IndexedDB) and
 * `current` (the thread content derived live from studio atoms).
 *
 * Every field compared here is always replaced immutably (never mutated in
 * place), so reference equality is sufficient and matches exactly what a
 * `useEffect` dependency array would have detected as "changed".
 */
function isSameThreadContent(
  synced: ThreadContentSignature | null,
  current: ThreadContentSignature
): boolean {
  if (!synced) return false
  return (
    synced.burstRun === current.burstRun &&
    synced.cameraLookLine === current.cameraLookLine &&
    synced.castingRun === current.castingRun &&
    synced.characterSheets === current.characterSheets &&
    synced.characterVoices === current.characterVoices &&
    synced.directorBrief === current.directorBrief &&
    synced.directorChat === current.directorChat &&
    synced.directorDurationSeconds === current.directorDurationSeconds &&
    synced.directorFrameUrls === current.directorFrameUrls &&
    synced.directorRun === current.directorRun &&
    synced.directorTakes === current.directorTakes &&
    synced.extraCharacters === current.extraCharacters &&
    synced.id === current.id &&
    synced.previz === current.previz &&
    synced.previzHighFidelity === current.previzHighFidelity &&
    synced.propSheets === current.propSheets &&
    synced.sceneBrief === current.sceneBrief &&
    synced.sceneStillFileName === current.sceneStillFileName &&
    synced.sceneStillImage === current.sceneStillImage &&
    synced.selectedVariantNumbers === current.selectedVariantNumbers &&
    synced.selfieFileName === current.selfieFileName &&
    synced.selfieImage === current.selfieImage &&
    synced.shotList === current.shotList &&
    synced.steeringNotes === current.steeringNotes &&
    synced.world === current.world &&
    synced.worldMatchStill === current.worldMatchStill &&
    synced.worldRefined === current.worldRefined
  )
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
  if (thread.world) return "world"
  if (thread.previz) return "previz"
  if (thread.propSheets.length > 0) return "props"
  if (thread.sceneStillImage || thread.sceneBrief.trim()) return "scene"
  if (
    thread.selectedVariantNumbers.length > 0 ||
    thread.extraCharacters.length > 0
  ) {
    return "sheets"
  }
  if (thread.castingRun) return "casting"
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
  let nextActiveId = activeId
  const migrated: CastingThread[] = []

  for (const thread of threads) {
    if (isReadableThreadId(thread.id)) {
      migrated.push(thread)
      continue
    }

    const oldId = thread.id
    const newId = createUniqueReadableThreadId(thread.createdAt, takenIds)

    let didRenameFolder = false
    try {
      const { renamed } = await renameThreadMediaFolder({
        fromThreadId: oldId,
        toThreadId: newId,
      })
      didRenameFolder = renamed
      const nextThread = rebaseThreadMediaUrls(thread, oldId, newId)
      await saveThreadToDb(nextThread)
      await deleteThreadFromDb(oldId)

      takenIds.add(newId)
      if (nextActiveId === oldId) nextActiveId = newId
      migrated.push(nextThread)
    } catch {
      if (didRenameFolder) {
        await renameThreadMediaFolder({
          fromThreadId: newId,
          toThreadId: oldId,
        }).catch(() => undefined)
      }
      migrated.push(thread)
    }
  }

  return { activeId: nextActiveId, threads: migrated }
}

/** Loads every stored thread plus the saved active ID, migrating legacy thread IDs. */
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
 */
export function useCastingThreads({
  cancelCameraReport,
  cancelPreviz,
  cancelShotList,
  cancelWorld,
  resetBurstMutation,
  resetCastingMutation,
  resetDirectorChat,
  resetDirectorMutation,
  resumeWorld,
}: UseCastingThreadsOptions) {
  const queryClient = useQueryClient()
  const [activeThreadId, setActiveThreadId] = useAtom(activeThreadIdAtom)
  const [threadsList, setThreadsList] = useAtom(threadsListAtom)
  const [isThreadsHydrated, setIsThreadsHydrated] = useAtom(
    isThreadsHydratedAtom
  )

  const [selfieImage, setSelfieImage] = useAtom(selfieImageAtom)
  const [selfieFileName, setSelfieFileName] = useAtom(selfieFileNameAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const [castingRun, setCastingRun] = useAtom(castingRunAtom)
  const [selectedVariantNumbers, setSelectedVariantNumbers] = useAtom(
    selectedVariantNumbersAtom
  )
  const [characterSheetsRecord, setCharacterSheetsRecord] = useAtom(
    characterSheetsRecordAtom
  )
  const [characterVoices, setCharacterVoices] = useAtom(characterVoicesAtom)
  const [sceneStillImage, setSceneStillImage] = useAtom(sceneStillImageAtom)
  const [sceneStillFileName, setSceneStillFileName] = useAtom(
    sceneStillFileNameAtom
  )
  const [sceneBrief, setSceneBrief] = useAtom(sceneBriefAtom)
  const [propSheets, setPropSheets] = useAtom(propSheetsAtom)
  const [previz, setPrevizState] = useAtom(previzAtom)
  const [previzHighFidelity, setPrevizHighFidelity] = useAtom(
    previzHighFidelityAtom
  )
  const [world, setWorldState] = useAtom(worldAtom)
  const [worldRefined, setWorldRefined] = useAtom(worldRefinedAtom)
  const [worldMatchStill, setWorldMatchStill] = useAtom(worldMatchStillAtom)
  const [burstRun, setBurstRun] = useAtom(burstRunAtom)
  const [directorRun, setDirectorRun] = useAtom(directorRunAtom)
  const [directorBrief, setDirectorBrief] = useAtom(directorBriefAtom)
  const [directorChat, setDirectorChat] = useAtom(directorChatAtom)
  const [directorTakes, setDirectorTakes] = useAtom(directorTakesAtom)
  const [cameraLookLine, setCameraLookLine] = useAtom(cameraLookLineAtom)
  const [directorDurationSeconds, setDirectorDurationSeconds] =
    useAtom(directorDurationAtom)
  const [directorFrameUrls, setDirectorFrameUrls] = useAtom(
    directorFrameUrlsAtom
  )
  const [extraCharacters, setExtraCharacters] = useAtom(extraCharactersAtom)
  const [shotList, setShotList] = useAtom(shotListAtom)
  const setDirectCastMode = useSetAtom(directCastModeAtom)
  const focusRequest = useAtomValue(canvasFocusRequestAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const hasInitializedRef = useRef(false)
  const threadsListRef = useRef<CastingThread[]>(threadsList)
  /**
   * Thread content last loaded from or written to IndexedDB. Compared against
   * the live derived snapshot below to decide whether a change needs saving,
   * instead of a one-shot "skip the next save" flag that could silently stay
   * set forever if `applyThreadToStudio` ever didn't itself change a studio atom.
   */
  const lastSyncedThreadRef = useRef<ThreadContentSignature | null>(null)

  // Mirrored into a ref (rather than read directly) so the auto-save effect
  // further down can look up the active thread's `createdAt`/title flags
  // without re-running itself whenever any other thread in the list changes.
  useEffect(() => {
    threadsListRef.current = threadsList
  }, [threadsList])

  function applyThreadToStudio(
    thread: CastingThread,
    stepId: CanvasStepId = getFurthestThreadStep(thread)
  ) {
    lastSyncedThreadRef.current = thread

    for (const sheet of Object.values(thread.characterSheets)) {
      if (sheet) {
        queryClient.setQueryData(
          castingQueryKeys.characterSheet(thread.id, sheet.variantNumber),
          sheet
        )
      }
    }

    resetCastingMutation()
    resetBurstMutation()
    resetDirectorMutation()
    resetDirectorChat()
    cancelCameraReport()
    cancelPreviz()
    cancelWorld()
    cancelShotList()
    setActiveThreadId(thread.id)
    setSelfieImage(thread.selfieImage)
    setSelfieFileName(thread.selfieFileName)
    setSteeringNotes(thread.steeringNotes)
    setCastingRun(thread.castingRun)
    setSelectedVariantNumbers(thread.selectedVariantNumbers)
    setCharacterSheetsRecord(thread.characterSheets)
    setCharacterVoices(thread.characterVoices)
    setSceneStillImage(thread.sceneStillImage)
    setSceneStillFileName(thread.sceneStillFileName)
    setSceneBrief(thread.sceneBrief)
    setPropSheets(thread.propSheets)
    setPrevizState(interruptPreviz(thread.previz))
    setPrevizHighFidelity(thread.previzHighFidelity)
    setWorldState(interruptWorld(thread.world))
    setWorldMatchStill(thread.worldMatchStill)
    setWorldRefined(thread.worldRefined)
    setBurstRun(thread.burstRun)
    setDirectorRun(thread.directorRun)
    setDirectorTakes(thread.directorTakes)
    setDirectorChat(thread.directorChat)
    setDirectorBrief(thread.directorBrief)
    setCameraLookLine(thread.cameraLookLine)
    setDirectorDurationSeconds(thread.directorDurationSeconds)
    setDirectorFrameUrls(thread.directorFrameUrls)
    setExtraCharacters(thread.extraCharacters)
    setShotList(thread.shotList)
    setDirectCastMode(thread.castingRun?.isDirectCast === true)
    resumeWorld()
    requestCanvasFocus({
      reason: "user",
      stepId,
    })
  }

  // An Effect Event so the one-time hydration below always runs the latest
  // `applyThreadToStudio` without it becoming an effect dependency.
  const hydrateFromDb = useEffectEvent(async () => {
    try {
      const { activeId: savedActiveId, threads: savedThreads } =
        await loadStoredThreads()

      if (savedThreads.length === 0) {
        const initialThread = createEmptyThread()
        await Promise.all([
          saveThreadToDb(initialThread),
          setActiveThreadIdInDb(initialThread.id),
        ])
        setThreadsList([initialThread])
        applyThreadToStudio(initialThread)
        setIsThreadsHydrated(true)
        return
      }

      const targetThread = pickInitialThread(savedThreads, savedActiveId)

      setThreadsList(savedThreads)
      applyThreadToStudio(targetThread)
      await setActiveThreadIdInDb(targetThread.id)
      setIsThreadsHydrated(true)
    } catch {
      const fallbackThread = createEmptyThread()
      setThreadsList([fallbackThread])
      applyThreadToStudio(fallbackThread)
      setIsThreadsHydrated(true)
    }
  })

  // Initial hydration from IndexedDB
  useEffect(() => {
    if (hasInitializedRef.current) return
    hasInitializedRef.current = true
    void hydrateFromDb()
  }, [])

  // Pure projection of the studio atoms onto the fields that should trigger
  // an auto-save. Deliberately does not read refs or compute timestamps (both
  // are impure and unsafe during render); the effect below does that work
  // only once it already knows, from this comparison, that a save is needed.
  const activeThreadContent = useMemo(
    (): ThreadContentSignature => ({
      burstRun,
      cameraLookLine,
      castingRun,
      characterSheets: characterSheetsRecord,
      characterVoices,
      directorBrief,
      directorChat,
      directorDurationSeconds,
      directorFrameUrls,
      directorRun,
      directorTakes,
      extraCharacters,
      id: activeThreadId,
      previz,
      previzHighFidelity,
      propSheets,
      sceneBrief,
      sceneStillFileName,
      sceneStillImage,
      selectedVariantNumbers,
      selfieFileName,
      selfieImage,
      shotList,
      steeringNotes,
      world,
      worldMatchStill,
      worldRefined,
    }),
    [
      activeThreadId,
      burstRun,
      cameraLookLine,
      castingRun,
      characterSheetsRecord,
      characterVoices,
      directorBrief,
      directorChat,
      directorDurationSeconds,
      directorFrameUrls,
      directorRun,
      directorTakes,
      extraCharacters,
      previz,
      previzHighFidelity,
      propSheets,
      sceneBrief,
      sceneStillFileName,
      sceneStillImage,
      selectedVariantNumbers,
      selfieFileName,
      selfieImage,
      shotList,
      steeringNotes,
      world,
      worldMatchStill,
      worldRefined,
    ]
  )

  // Syncs the active thread to IndexedDB (an external system) whenever its
  // derived content diverges from what was last loaded from or saved to it.
  useEffect(() => {
    if (!isThreadsHydrated) return
    if (isSameThreadContent(lastSyncedThreadRef.current, activeThreadContent)) {
      return
    }

    const existing = threadsListRef.current.find(
      (item) => item.id === activeThreadContent.id
    )
    const now = Date.now()
    const nextThread: CastingThread = {
      ...activeThreadContent,
      createdAt: existing?.createdAt ?? now,
      schemaVersion: 2,
      title: existing?.titleManuallyEdited
        ? existing.title
        : deriveThreadTitle(activeThreadContent),
      titleManuallyEdited: existing?.titleManuallyEdited ?? false,
      updatedAt: now,
    }

    lastSyncedThreadRef.current = nextThread

    setThreadsList((prev) => {
      const others = prev.filter((item) => item.id !== nextThread.id)
      return [nextThread, ...others].toSorted(
        (a, b) => b.updatedAt - a.updatedAt
      )
    })

    void saveThreadToDb(nextThread).catch(() => undefined)
  }, [activeThreadContent, isThreadsHydrated, setThreadsList])

  /**
   * Creates a new empty casting thread (or focuses the current thread if already empty).
   */
  function createNewThread() {
    const currentThread = threadsListRef.current.find(
      (item) => item.id === activeThreadId
    )
    if (currentThread && isThreadEmpty(currentThread)) {
      requestCanvasFocus({ reason: "user", stepId: "reference" })
      return currentThread.id
    }

    const newThread = createEmptyThread()
    setThreadsList((prev) => [newThread, ...prev])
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
    if (threadId === activeThreadId) return
    const target = threadsListRef.current.find((item) => item.id === threadId)
    if (!target) return

    applyThreadToStudio(target, focusRequest?.stepId)
    void setActiveThreadIdInDb(target.id).catch(() => undefined)
  }

  /**
   * Renames a thread in the sidebar and persists the custom title in IndexedDB.
   */
  function renameThread(threadId: string, nextTitle: string) {
    const target = threadsListRef.current.find((item) => item.id === threadId)
    if (!target) return

    const trimmed = nextTitle.trim()
    const updated: CastingThread = {
      ...target,
      title: trimmed || DEFAULT_THREAD_TITLE,
      titleManuallyEdited: Boolean(trimmed),
      updatedAt: Date.now(),
    }

    setThreadsList((prev) =>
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
    const target = threadsListRef.current.find((item) => item.id === threadId)
    const remaining = threadsListRef.current.filter(
      (item) => item.id !== threadId
    )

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
      setThreadsList([freshThread])
      applyThreadToStudio(freshThread)
      void Promise.all([
        saveThreadToDb(freshThread),
        setActiveThreadIdInDb(freshThread.id),
      ]).catch(() => undefined)
      return
    }

    setThreadsList(remaining)
    if (threadId === activeThreadId) {
      const nextActive = remaining[0]!
      applyThreadToStudio(nextActive, focusRequest?.stepId)
      void setActiveThreadIdInDb(nextActive.id).catch(() => undefined)
    }
  }

  /**
   * Resets the currently active thread back to a blank Step 1 state and cleans up its local media files.
   */
  function resetActiveThread() {
    const current = threadsListRef.current.find(
      (item) => item.id === activeThreadId
    )
    if (current) {
      const others = threadsListRef.current.filter(
        (item) => item.id !== activeThreadId
      )
      void deleteUploadedAndGeneratedMedia(
        collectOrphanedMediaUrls(current, others)
      ).catch(() => undefined)
    }

    queryClient.removeQueries({
      queryKey: castingQueryKeys.characterSheets(activeThreadId),
    })

    const resetThread = createEmptyThread(activeThreadId)
    setThreadsList((prev) =>
      prev
        .map((item) => (item.id === activeThreadId ? resetThread : item))
        .toSorted((a, b) => b.updatedAt - a.updatedAt)
    )
    applyThreadToStudio(resetThread)
    void saveThreadToDb(resetThread).catch(() => undefined)
  }

  return {
    activeThreadId,
    createNewThread,
    deleteThread,
    isThreadsHydrated,
    renameThread,
    resetActiveThread,
    selectThread,
    threads: threadsList,
  }
}
