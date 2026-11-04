"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useAtom, useSetAtom } from "jotai"
import { useCallback, useEffect, useRef } from "react"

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
}

function getFurthestThreadStep(thread: CastingThread): CanvasStepId {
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
  const setDirectCastMode = useSetAtom(directCastModeAtom)
  const setInspectedMedia = useSetAtom(inspectedMediaAtom)
  const requestCanvasFocus = useSetAtom(requestCanvasFocusAtom)

  const isApplyingThreadRef = useRef(false)
  const hasInitializedRef = useRef(false)
  const threadsListRef = useRef<CastingThread[]>(threadsList)

  useEffect(() => {
    threadsListRef.current = threadsList
  }, [threadsList])

  const applyThreadToStudio = useCallback(
    (thread: CastingThread) => {
      isApplyingThreadRef.current = true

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
      setActiveThreadId,
      setBurstRun,
      setCastingRun,
      setCharacterSheetsRecord,
      setDirectCastMode,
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

  // Reactive auto-save of the active thread to IndexedDB whenever studio state changes
  useEffect(() => {
    if (!isThreadsHydrated) return

    if (isApplyingThreadRef.current) {
      isApplyingThreadRef.current = false
      return
    }

    const existing = threadsListRef.current.find(
      (item) => item.id === activeThreadId
    )
    const now = Date.now()
    const nextTitle = existing?.titleManuallyEdited
      ? existing.title
      : deriveThreadTitle({
          castingRun,
          sceneBrief,
          selfieFileName,
          steeringNotes,
        })

    const updatedThread: CastingThread = {
      burstRun,
      castingRun,
      characterSheets: characterSheetsRecord,
      createdAt: existing?.createdAt ?? now,
      id: activeThreadId,
      propSheets,
      sceneBrief,
      sceneStillFileName,
      sceneStillImage,
      schemaVersion: 2,
      selectedVariantNumbers,
      selfieFileName,
      selfieImage,
      steeringNotes,
      title: nextTitle,
      titleManuallyEdited: existing?.titleManuallyEdited ?? false,
      updatedAt: now,
    }

    setThreadsList((prev) => {
      const others = prev.filter((item) => item.id !== activeThreadId)
      return [updatedThread, ...others].sort(
        (a, b) => b.updatedAt - a.updatedAt
      )
    })

    void saveThreadToDb(updatedThread).catch(() => undefined)
  }, [
    activeThreadId,
    burstRun,
    castingRun,
    characterSheetsRecord,
    isThreadsHydrated,
    propSheets,
    sceneBrief,
    sceneStillFileName,
    sceneStillImage,
    selectedVariantNumbers,
    selfieFileName,
    selfieImage,
    setThreadsList,
    steeringNotes,
  ])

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
