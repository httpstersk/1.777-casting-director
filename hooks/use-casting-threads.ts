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
  enabledBurstIdsAtom,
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
import { isPrevizBuilding } from "@/lib/previz/machine"
import { hasLiveThreadJobs } from "@/lib/runs"
import { interruptPreviz } from "@/lib/previz/state"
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
  restoreInterruptedThreadRuns,
  saveThreadToDb,
  setActiveThreadIdInDb,
} from "@/lib/storage"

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
 * auto-save, deliberately excluding the bookkeeping fields (`createdAt`,
 * `title`, `titleManuallyEdited`, `updatedAt`) that only get computed once a
 * save is already known to be needed.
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
  | "enabledBurstIds"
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
    synced.burstResolution === current.burstResolution &&
    synced.burstRun === current.burstRun &&
    synced.cameraLookLine === current.cameraLookLine &&
    synced.castingRun === current.castingRun &&
    synced.castingVividness === current.castingVividness &&
    synced.characterPerformanceNotes === current.characterPerformanceNotes &&
    synced.characterSheets === current.characterSheets &&
    synced.characterVideoSheets === current.characterVideoSheets &&
    synced.characterVoiceAccents === current.characterVoiceAccents &&
    synced.characterVoices === current.characterVoices &&
    synced.directorBrief === current.directorBrief &&
    synced.directorChat === current.directorChat &&
    synced.directorDurationSeconds === current.directorDurationSeconds &&
    synced.directorFrameUrls === current.directorFrameUrls &&
    synced.directorRun === current.directorRun &&
    synced.directorTakes === current.directorTakes &&
    synced.enabledBurstIds === current.enabledBurstIds &&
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
    synced.selfieImages === current.selfieImages &&
    synced.sheetInheritSceneLighting === current.sheetInheritSceneLighting &&
    synced.shotList === current.shotList &&
    synced.steeringNotes === current.steeringNotes &&
    synced.uploadedCharacterSheets === current.uploadedCharacterSheets &&
    synced.videoSheetResolution === current.videoSheetResolution &&
    synced.voiceAuditions === current.voiceAuditions &&
    synced.wardrobeImages === current.wardrobeImages &&
    synced.wardrobeNotes === current.wardrobeNotes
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
  abortThreadRuns,
  cancelCameraReport,
  cancelShotList,
  cancelWardrobeAnalysis,
  resetDirectorChat,
}: UseCastingThreadsOptions) {
  const queryClient = useQueryClient()
  const [activeThreadId, setActiveThreadId] = useAtom(activeThreadIdAtom)
  const [threadsList, setThreadsList] = useAtom(threadsListAtom)
  const [isThreadsHydrated, setIsThreadsHydrated] = useAtom(
    isThreadsHydratedAtom
  )

  const [selfieImages, setSelfieImages] = useAtom(selfieImagesAtom)
  const selfieImage = selfieImages[0] ?? null
  const [selfieFileName, setSelfieFileName] = useAtom(selfieFileNameAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const [castingVividness, setCastingVividness] = useAtom(castingVividnessAtom)
  const [wardrobeImages, setWardrobeImages] = useAtom(wardrobeImagesAtom)
  const [wardrobeNotes, setWardrobeNotes] = useAtom(wardrobeNotesAtom)
  const [castingRun, setCastingRun] = useAtom(castingRunAtom)
  const [selectedVariantNumbers, setSelectedVariantNumbers] = useAtom(
    selectedVariantNumbersAtom
  )
  const [characterSheetsRecord, setCharacterSheetsRecord] = useAtom(
    characterSheetsRecordAtom
  )
  const [sheetInheritSceneLighting, setSheetInheritSceneLighting] = useAtom(
    sheetInheritSceneLightingAtom
  )
  const [characterVoices, setCharacterVoices] = useAtom(characterVoicesAtom)
  const [voiceAuditions, setVoiceAuditions] = useAtom(voiceAuditionsAtom)
  const [characterVideoSheets, setCharacterVideoSheets] = useAtom(
    characterVideoSheetsAtom
  )
  const [characterPerformanceNotes, setCharacterPerformanceNotes] = useAtom(
    characterPerformanceNotesAtom
  )
  const [characterVoiceAccents, setCharacterVoiceAccents] = useAtom(
    characterVoiceAccentsAtom
  )
  const [videoSheetResolution, setVideoSheetResolution] = useAtom(
    videoSheetResolutionAtom
  )
  const clearVoiceUploads = useSetAtom(characterVoiceUploadsAtom)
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
  const [burstResolution, setBurstResolution] = useAtom(burstResolutionAtom)
  const [burstRun, setBurstRun] = useAtom(burstRunAtom)
  const [enabledBurstIds, setEnabledBurstIds] = useAtom(enabledBurstIdsAtom)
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
  const [uploadedCharacterSheets, setUploadedCharacterSheets] = useAtom(
    uploadedCharacterSheetsAtom
  )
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
    savedThread: CastingThread,
    stepId: CanvasStepId = getFurthestThreadStep(savedThread)
  ) {
    lastSyncedThreadRef.current = savedThread
    // A thread whose media jobs are still running in this session keeps its
    // live in-flight states; only detached work (after a page reload, or a
    // job that ended without settling) restores as retryable.
    const live = hasLiveThreadJobs(savedThread.id)
    const thread = live ? savedThread : restoreInterruptedThreadRuns(savedThread)

    for (const sheet of Object.values(thread.characterSheets)) {
      if (sheet) {
        queryClient.setQueryData(
          castingQueryKeys.characterSheet(thread.id, sheet.variantNumber),
          sheet
        )
      }
    }

    // Media generation keeps running for the thread being left; only the
    // cheap advisory agents (chat reply, camera analysis, shot list draft)
    // are interrupted by the switch.
    resetDirectorChat()
    cancelCameraReport()
    cancelShotList()
    cancelWardrobeAnalysis()
    clearVoiceUploads({})
    setActiveThreadId(thread.id)
    setSelfieImages(
      thread.selfieImages && thread.selfieImages.length > 0
        ? thread.selfieImages
        : thread.selfieImage
          ? [thread.selfieImage]
          : []
    )
    setSelfieFileName(thread.selfieFileName)
    setSteeringNotes(thread.steeringNotes)
    setCastingVividness(thread.castingVividness)
    setWardrobeImages(thread.wardrobeImages)
    setWardrobeNotes(thread.wardrobeNotes)
    setCastingRun(thread.castingRun)
    setSelectedVariantNumbers(thread.selectedVariantNumbers)
    setCharacterSheetsRecord(thread.characterSheets)
    setSheetInheritSceneLighting(thread.sheetInheritSceneLighting ?? false)
    setCharacterVoices(thread.characterVoices)
    setVoiceAuditions(thread.voiceAuditions)
    setCharacterVideoSheets(thread.characterVideoSheets)
    setCharacterVoiceAccents(thread.characterVoiceAccents)
    setCharacterPerformanceNotes(thread.characterPerformanceNotes)
    setVideoSheetResolution(thread.videoSheetResolution)
    setSceneStillImage(thread.sceneStillImage)
    setSceneStillFileName(thread.sceneStillFileName)
    setSceneBrief(thread.sceneBrief)
    setPropSheets(thread.propSheets)
    setPrevizState(
      !live && isPrevizBuilding(thread.previz)
        ? interruptPreviz(thread.previz)
        : thread.previz
    )
    setPrevizHighFidelity(thread.previzHighFidelity)
    setBurstResolution(thread.burstResolution)
    setBurstRun(thread.burstRun)
    setEnabledBurstIds(thread.enabledBurstIds)
    setDirectorRun(thread.directorRun)
    setDirectorTakes(thread.directorTakes)
    setDirectorChat(thread.directorChat)
    setDirectorBrief(thread.directorBrief)
    setCameraLookLine(thread.cameraLookLine)
    setDirectorDurationSeconds(thread.directorDurationSeconds)
    setDirectorFrameUrls(thread.directorFrameUrls)
    setExtraCharacters(thread.extraCharacters)
    setUploadedCharacterSheets(thread.uploadedCharacterSheets)
    setShotList(thread.shotList)
    setDirectCastMode(thread.castingRun?.isDirectCast === true)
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
      burstResolution,
      burstRun,
      cameraLookLine,
      castingRun,
      castingVividness,
      characterPerformanceNotes,
      characterSheets: characterSheetsRecord,
      characterVideoSheets,
      characterVoiceAccents,
      characterVoices,
      directorBrief,
      directorChat,
      directorDurationSeconds,
      directorFrameUrls,
      directorRun,
      directorTakes,
      enabledBurstIds,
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
      selfieImages,
      sheetInheritSceneLighting,
      shotList,
      steeringNotes,
      uploadedCharacterSheets,
      videoSheetResolution,
      voiceAuditions,
      wardrobeImages,
      wardrobeNotes,
    }),
    [
      activeThreadId,
      burstResolution,
      burstRun,
      cameraLookLine,
      castingRun,
      castingVividness,
      characterPerformanceNotes,
      characterSheetsRecord,
      characterVideoSheets,
      characterVoiceAccents,
      characterVoices,
      directorBrief,
      directorChat,
      directorDurationSeconds,
      directorFrameUrls,
      directorRun,
      directorTakes,
      enabledBurstIds,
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
      selfieImages,
      sheetInheritSceneLighting,
      shotList,
      steeringNotes,
      uploadedCharacterSheets,
      videoSheetResolution,
      voiceAuditions,
      wardrobeImages,
      wardrobeNotes,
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
    abortThreadRuns(threadId)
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
    abortThreadRuns(activeThreadId)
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
