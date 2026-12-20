import { getDefaultStore, type PrimitiveAtom } from "jotai"

import {
  activeThreadIdAtom,
  burstRunAtom,
  castingRunAtom,
  characterPerformanceNotesAtom,
  characterSheetsRecordAtom,
  characterVideoSheetsAtom,
  characterVoiceAccentsAtom,
  characterVoicesAtom,
  directorChatAtom,
  directorRunAtom,
  directorTakesAtom,
  previzAtom,
  threadsListAtom,
  uploadedCharacterSheetsAtom,
  voiceAuditionsAtom,
} from "@/lib/atoms"
import { type CastingThread, saveThreadToDb } from "@/lib/storage"

/**
 * Thread-record fields a media job may keep writing after the user switched
 * to another thread, each mapped to the atom that mirrors it while the thread
 * is active.
 */
const FIELD_ATOMS: {
  [K in ThreadField]: PrimitiveAtom<CastingThread[K]>
} = {
  burstRun: burstRunAtom,
  castingRun: castingRunAtom,
  characterPerformanceNotes: characterPerformanceNotesAtom,
  characterSheets: characterSheetsRecordAtom,
  characterVideoSheets: characterVideoSheetsAtom,
  characterVoiceAccents: characterVoiceAccentsAtom,
  characterVoices: characterVoicesAtom,
  directorChat: directorChatAtom,
  directorRun: directorRunAtom,
  directorTakes: directorTakesAtom,
  previz: previzAtom,
  uploadedCharacterSheets: uploadedCharacterSheetsAtom,
  voiceAuditions: voiceAuditionsAtom,
}

/** Thread fields a job can route through {@link writeThreadField}. */
export type ThreadField =
  | "burstRun"
  | "castingRun"
  | "characterPerformanceNotes"
  | "characterSheets"
  | "characterVideoSheets"
  | "characterVoiceAccents"
  | "characterVoices"
  | "directorChat"
  | "directorRun"
  | "directorTakes"
  | "previz"
  | "uploadedCharacterSheets"
  | "voiceAuditions"

/** True while `threadId` is the thread on screen. */
export function isActiveThread(threadId: string): boolean {
  return getDefaultStore().get(activeThreadIdAtom) === threadId
}

/** Reads `field` from whichever store currently owns `threadId`'s state. */
export function readThreadField<K extends ThreadField>(
  threadId: string,
  field: K
): CastingThread[K] | undefined {
  const store = getDefaultStore()
  if (store.get(activeThreadIdAtom) === threadId) {
    return store.get(FIELD_ATOMS[field])
  }
  return store.get(threadsListAtom).find((thread) => thread.id === threadId)?.[
    field
  ]
}

/** Applies one background field update without recreating the list when the field is unchanged. */
export function updateBackgroundThreadField<K extends ThreadField>(
  threads: readonly CastingThread[],
  threadId: string,
  field: K,
  updater: (prev: CastingThread[K]) => CastingThread[K]
): { threads: readonly CastingThread[]; updated?: CastingThread } {
  let updated: CastingThread | undefined
  const next = threads.map((thread) => {
    if (thread.id !== threadId) return thread
    const nextField = updater(thread[field])
    if (Object.is(nextField, thread[field])) return thread
    updated = { ...thread, [field]: nextField } as CastingThread
    return updated
  })
  return { threads: updated ? next : threads, updated }
}

/**
 * Applies `updater` to `field` of `threadId`, wherever that thread's state
 * currently lives: the studio atoms while it is active (the auto-save effect
 * persists those), or its `threadsListAtom` record plus IndexedDB while it is
 * generating in the background.
 *
 * This is the switch-surviving successor of `writeIfActiveThread` for media
 * generation: results land in the thread that started the work instead of
 * being dropped. Writes for a deleted thread are dropped, and background
 * writes keep the thread's `updatedAt` so the sidebar order does not shuffle
 * on every streamed event.
 */
export function writeThreadField<K extends ThreadField>(
  threadId: string,
  field: K,
  updater: (prev: CastingThread[K]) => CastingThread[K]
): void {
  const store = getDefaultStore()
  if (store.get(activeThreadIdAtom) === threadId) {
    store.set(FIELD_ATOMS[field], updater)
    return
  }

  let result: ReturnType<typeof updateBackgroundThreadField<K>> | undefined
  store.set(threadsListAtom, (prev) => {
    result = updateBackgroundThreadField(prev, threadId, field, updater)
    return result.threads as CastingThread[]
  })
  if (result?.updated)
    void saveThreadToDb(result.updated).catch(() => undefined)
}
