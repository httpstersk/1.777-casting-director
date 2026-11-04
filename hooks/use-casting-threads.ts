"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useAtom, useSetAtom } from "jotai"
import { useCallback, useEffect, useMemo, useRef } from "react"

import {
  castingQueryKeys,
  deleteUploadedAndGeneratedMedia,
  renameThreadMediaFolder,
} from "@/lib/api"
import {
  activeThreadIdAtom,
  burstRunAtom,
  type CanvasStepId,
  castingRunAtom,
  characterSheetsRecordAtom,
  directCastModeAtom,
  directorBriefAtom,
  directorDurationAtom,
  directorFrameUrlsAtom,
  directorRunAtom,
  inspectedMediaAtom,
  isThreadsHydratedAtom,
  propSheetsAtom,
  requestCanvasFocusAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
  threadsListAtom,
} from "@/lib/atoms"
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
  /** Aborts any in-flight Step 5 Burst Shooting Director stream. */
  resetBurstMutation: () => void
  /** Aborts any in-flight Step 2 Face Variation Casting Director stream. */
  resetCastingMutation: () => void
  /** Aborts any in-flight Step 8 Epic Director stream. */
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
  | "castingRun"
  | "characterSheets"
  | "directorBrief"
  | "directorDurationSeconds"
  | "directorFrameUrls"
  | "directorRun"
  | "id"
  | "propSheets"
  | "sceneBrief"
  | "sceneStillFileName"
  | "sceneStillImage"
  | "selectedVariantNumbers"
  | "selfieFileName"
  | "selfieImage"
  | "steeringNotes"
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
    synced.castingRun === current.castingRun &&
    synced.characterSheets === current.characterSheets &&
    synced.directorBrief === current.directorBrief &&
    synced.directorDurationSeconds === current.directorDurationSeconds &&
    synced.directorFrameUrls === current.directorFrameUrls &&
    synced.directorRun === current.directorRun &&
    synced.id === current.id &&
    synced.propSheets === current.propSheets &&
    synced.sceneBrief === current.sceneBrief &&
    synced.sceneStillFileName === current.sceneStillFileName &&
    synced.sceneStillImage === current.sceneStillImage &&
    synced.selectedVariantNumbers === current.selectedVariantNumbers &&
    synced.selfieFileName === current.selfieFileName &&
    synced.selfieImage === current.selfieImage &&
    synced.steeringNotes === current.steeringNotes
  )
}

function getFurthestThreadStep(thread: CastingThread): CanvasStepId {
  if (thread.directorRun) return "director"
  if (thread.burstRun) return "bursts"
  if (thread.propSheets.length > 0) return "props"
  if (thread.sceneStillImage || thread.sceneBrief.trim()) return "scene"
  if (thread.selectedVariantNumbers.length > 0) return "sheets"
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

/**
 * Manages multi-thread studio history backed by IndexedDB (`1777-casting-director-db`)
 * and cleans up local filesystem media (`public/generated/`) when threads are deleted or reset.
 */
export function useCastingThreads({
  resetBurstMutation,
  resetCastingMutation,
  resetDirectorMutation,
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
  const [sceneStillImage, setSceneStillImage] = useAtom(sceneStillImageAtom)
  const [sceneStillFileName, setSceneStillFileName] = useAtom(
    sceneStillFileNameAtom
  )
  const [sceneBrief, setSceneBrief] = useAtom(sceneBriefAtom)
  const [propSheets, setPropSheets] = useAtom(propSheetsAtom)
  const [burstRun, setBurstRun] = useAtom(burstRunAtom)
  const [directorRun, setDirectorRun] = useAtom(directorRunAtom)
  const [directorBrief, setDirectorBrief] = useAtom(directorBriefAtom)
  const [directorDurationSeconds, setDirectorDurationSeconds] =
    useAtom(directorDurationAtom)
  const [directorFrameUrls, setDirectorFrameUrls] = useAtom(
    directorFrameUrlsAtom
  )
  const setDirectCastMode = useSetAtom(directCastModeAtom)
  const setInspectedMedia = useSetAtom(inspectedMediaAtom)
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

  const applyThreadToStudio = useCallback(
    (thread: CastingThread) => {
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
      setActiveThreadId(thread.id)
      setSelfieImage(thread.selfieImage)
      setSelfieFileName(thread.selfieFileName)
      setSteeringNotes(thread.steeringNotes)
      setCastingRun(thread.castingRun)
      setSelectedVariantNumbers(thread.selectedVariantNumbers)
      setCharacterSheetsRecord(thread.characterSheets)
      setSceneStillImage(thread.sceneStillImage)
      setSceneStillFileName(thread.sceneStillFileName)
      setSceneBrief(thread.sceneBrief)
      setPropSheets(thread.propSheets)
      setBurstRun(thread.burstRun)
      setDirectorRun(thread.directorRun)
      setDirectorBrief(thread.directorBrief)
      setDirectorDurationSeconds(thread.directorDurationSeconds)
      setDirectorFrameUrls(thread.directorFrameUrls)
      setDirectCastMode(thread.castingRun?.isDirectCast === true)
      setInspectedMedia(null)
      requestCanvasFocus({
        reason: "user",
        stepId: getFurthestThreadStep(thread),
      })
    },
    [
      queryClient,
      requestCanvasFocus,
      resetBurstMutation,
      resetCastingMutation,
      resetDirectorMutation,
      setActiveThreadId,
      setBurstRun,
      setCastingRun,
      setCharacterSheetsRecord,
      setDirectCastMode,
      setDirectorBrief,
      setDirectorDurationSeconds,
      setDirectorFrameUrls,
      setDirectorRun,
      setInspectedMedia,
      setPropSheets,
      setSceneBrief,
      setSceneStillFileName,
      setSceneStillImage,
      setSelectedVariantNumbers,
      setSelfieFileName,
      setSelfieImage,
      setSteeringNotes,
    ]
  )

  // Initial hydration from IndexedDB
  useEffect(() => {
    if (hasInitializedRef.current) return
    hasInitializedRef.current = true

    void (async () => {
      try {
        const [storedThreads, storedActiveId] = await Promise.all([
          listThreadsFromDb(),
          getActiveThreadIdFromDb(),
        ])
        const { activeId: savedActiveId, threads: savedThreads } =
          await migrateLegacyThreadIds(storedThreads, storedActiveId)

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

        const targetThread =
          savedThreads.find((item) => item.id === savedActiveId) ??
          savedThreads[0]!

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
    })()
  }, [applyThreadToStudio, setIsThreadsHydrated, setThreadsList])

  // Pure projection of the studio atoms onto the fields that should trigger
  // an auto-save. Deliberately does not read refs or compute timestamps (both
  // are impure and unsafe during render); the effect below does that work
  // only once it already knows, from this comparison, that a save is needed.
  const activeThreadContent = useMemo(
    (): ThreadContentSignature => ({
      burstRun,
      castingRun,
      characterSheets: characterSheetsRecord,
      directorBrief,
      directorDurationSeconds,
      directorFrameUrls,
      directorRun,
      id: activeThreadId,
      propSheets,
      sceneBrief,
      sceneStillFileName,
      sceneStillImage,
      selectedVariantNumbers,
      selfieFileName,
      selfieImage,
      steeringNotes,
    }),
    [
      activeThreadId,
      burstRun,
      castingRun,
      characterSheetsRecord,
      directorBrief,
      directorDurationSeconds,
      directorFrameUrls,
      directorRun,
      propSheets,
      sceneBrief,
      sceneStillFileName,
      sceneStillImage,
      selectedVariantNumbers,
      selfieFileName,
      selfieImage,
      steeringNotes,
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
      return [nextThread, ...others].sort((a, b) => b.updatedAt - a.updatedAt)
    })

    void saveThreadToDb(nextThread).catch(() => undefined)
  }, [activeThreadContent, isThreadsHydrated, setThreadsList])

  /**
   * Creates a new empty casting thread (or focuses the current thread if already empty).
   */
  const createNewThread = useCallback(() => {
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
  }, [activeThreadId, applyThreadToStudio, requestCanvasFocus, setThreadsList])

  /**
   * Switches the active studio workspace to an existing thread from the sidebar.
   */
  const selectThread = useCallback(
    (threadId: string) => {
      if (threadId === activeThreadId) return
      const target = threadsListRef.current.find((item) => item.id === threadId)
      if (!target) return

      applyThreadToStudio(target)
      void setActiveThreadIdInDb(target.id).catch(() => undefined)
    },
    [activeThreadId, applyThreadToStudio]
  )

  /**
   * Renames a thread in the sidebar and persists the custom title in IndexedDB.
   */
  const renameThread = useCallback(
    (threadId: string, nextTitle: string) => {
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
          .sort((a, b) => b.updatedAt - a.updatedAt)
      )
      void saveThreadToDb(updated).catch(() => undefined)
    },
    [setThreadsList]
  )

  /**
   * Deletes a thread from IndexedDB and removes its orphaned `/generated/...` media files from disk.
   */
  const deleteThread = useCallback(
    (threadId: string) => {
      const target = threadsListRef.current.find((item) => item.id === threadId)
      const remaining = threadsListRef.current.filter(
        (item) => item.id !== threadId
      )

      if (target) {
        const usedByRemaining = new Set(
          remaining.flatMap((item) => collectThreadMediaUrls(item))
        )
        const orphanedUrls = collectThreadMediaUrls(target).filter(
          (url) => !usedByRemaining.has(url)
        )
        void deleteUploadedAndGeneratedMedia(orphanedUrls).catch(
          () => undefined
        )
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
        applyThreadToStudio(nextActive)
        void setActiveThreadIdInDb(nextActive.id).catch(() => undefined)
      }
    },
    [activeThreadId, applyThreadToStudio, queryClient, setThreadsList]
  )

  /**
   * Resets the currently active thread back to a blank Step 1 state and cleans up its local media files.
   */
  const resetActiveThread = useCallback(() => {
    const current = threadsListRef.current.find(
      (item) => item.id === activeThreadId
    )
    if (current) {
      const others = threadsListRef.current.filter(
        (item) => item.id !== activeThreadId
      )
      const usedByOthers = new Set(
        others.flatMap((item) => collectThreadMediaUrls(item))
      )
      const orphanedUrls = collectThreadMediaUrls(current).filter(
        (url) => !usedByOthers.has(url)
      )
      void deleteUploadedAndGeneratedMedia(orphanedUrls).catch(() => undefined)
    }

    queryClient.removeQueries({
      queryKey: castingQueryKeys.characterSheets(activeThreadId),
    })

    const resetThread = createEmptyThread(activeThreadId)
    setThreadsList((prev) =>
      prev
        .map((item) => (item.id === activeThreadId ? resetThread : item))
        .sort((a, b) => b.updatedAt - a.updatedAt)
    )
    applyThreadToStudio(resetThread)
    void saveThreadToDb(resetThread).catch(() => undefined)
  }, [activeThreadId, applyThreadToStudio, queryClient, setThreadsList])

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
