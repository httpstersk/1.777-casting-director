"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useAtom, useSetAtom } from "jotai"
import { useCallback, useEffect, useRef } from "react"

import { castingQueryKeys, deleteUploadedAndGeneratedMedia } from "@/lib/api"
import {
  activeThreadIdAtom,
  burstResultAtom,
  burstStatusMessageAtom,
  castingResultAtom,
  characterSheetsRecordAtom,
  inspectedMediaAtom,
  isThreadsHydratedAtom,
  sceneBriefAtom,
  sceneStillFileNameAtom,
  sceneStillImageAtom,
  selectedVariantNumbersAtom,
  selfieFileNameAtom,
  selfieImageAtom,
  steeringNotesAtom,
  threadsListAtom,
  workflowStageAtom,
} from "@/lib/atoms"
import {
  type CastingThread,
  collectThreadMediaUrls,
  createEmptyThread,
  DEFAULT_THREAD_TITLE,
  deleteThreadFromDb,
  deriveThreadTitle,
  getActiveThreadIdFromDb,
  isThreadEmpty,
  listThreadsFromDb,
  saveThreadToDb,
  setActiveThreadIdInDb,
} from "@/lib/storage"

/** Options passed to {@link useCastingThreads}. */
export interface UseCastingThreadsOptions {
  /** Resets the Step 6 Burst Shooting Director mutation state. */
  resetBurstMutation: () => void
  /** Resets the Step 2 Face Variation Casting Director mutation state. */
  resetCastingMutation: () => void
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

  const [workflowStage, setWorkflowStage] = useAtom(workflowStageAtom)
  const [selfieImage, setSelfieImage] = useAtom(selfieImageAtom)
  const [selfieFileName, setSelfieFileName] = useAtom(selfieFileNameAtom)
  const [steeringNotes, setSteeringNotes] = useAtom(steeringNotesAtom)
  const [castingResult, setCastingResult] = useAtom(castingResultAtom)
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
  const [burstResult, setBurstResult] = useAtom(burstResultAtom)
  const setBurstStatusMessage = useSetAtom(burstStatusMessageAtom)
  const setInspectedMedia = useSetAtom(inspectedMediaAtom)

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
      setWorkflowStage(thread.workflowStage)
      setSelfieImage(thread.selfieImage)
      setSelfieFileName(thread.selfieFileName)
      setSteeringNotes(thread.steeringNotes)
      setCastingResult(thread.castingResult)
      setSelectedVariantNumbers(thread.selectedVariantNumbers)
      setCharacterSheetsRecord(thread.characterSheets)
      setSceneStillImage(thread.sceneStillImage)
      setSceneStillFileName(thread.sceneStillFileName)
      setSceneBrief(thread.sceneBrief)
      setBurstResult(thread.burstResult)
      setBurstStatusMessage(null)
      setInspectedMedia(null)
    },
    [
      queryClient,
      resetBurstMutation,
      resetCastingMutation,
      setActiveThreadId,
      setBurstResult,
      setBurstStatusMessage,
      setCastingResult,
      setCharacterSheetsRecord,
      setInspectedMedia,
      setSceneBrief,
      setSceneStillFileName,
      setSceneStillImage,
      setSelectedVariantNumbers,
      setSelfieFileName,
      setSelfieImage,
      setSteeringNotes,
      setWorkflowStage,
    ]
  )

  // Initial hydration from IndexedDB
  useEffect(() => {
    if (hasInitializedRef.current) return
    hasInitializedRef.current = true

    void (async () => {
      try {
        const [savedThreads, savedActiveId] = await Promise.all([
          listThreadsFromDb(),
          getActiveThreadIdFromDb(),
        ])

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
          castingResult,
          sceneBrief,
          selectedVariantNumbers,
          selfieFileName,
          steeringNotes,
        })

    const updatedThread: CastingThread = {
      burstResult,
      castingResult,
      characterSheets: characterSheetsRecord,
      createdAt: existing?.createdAt ?? now,
      id: activeThreadId,
      sceneBrief,
      sceneStillFileName,
      sceneStillImage,
      selectedVariantNumbers,
      selfieFileName,
      selfieImage,
      steeringNotes,
      title: nextTitle,
      titleManuallyEdited: existing?.titleManuallyEdited ?? false,
      updatedAt: now,
      workflowStage,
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
    burstResult,
    castingResult,
    characterSheetsRecord,
    isThreadsHydrated,
    sceneBrief,
    sceneStillFileName,
    sceneStillImage,
    selectedVariantNumbers,
    selfieFileName,
    selfieImage,
    setThreadsList,
    steeringNotes,
    workflowStage,
  ])

  /**
   * Creates a new empty casting thread (or focuses the current thread if already empty).
   */
  const createNewThread = useCallback(() => {
    const currentThread = threadsListRef.current.find(
      (item) => item.id === activeThreadId
    )
    if (currentThread && isThreadEmpty(currentThread)) {
      setWorkflowStage("selfie")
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
  }, [activeThreadId, applyThreadToStudio, setThreadsList, setWorkflowStage])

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
