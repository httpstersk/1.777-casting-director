import { atom } from "jotai"

import type { PrevizTransform } from "@/lib/pipeline/types"

import { emptyHistory, type PrevizHistory } from "./history"

/** Undo and redo of the active thread's previz world. */
export const previzHistoryAtom = atom<PrevizHistory>(emptyHistory(""))

/** Transform of the object being dragged, updated on every frame of the drag so the inspector follows it. */
export const previzLiveTransformAtom = atom<{
  id: string
  transform: PrevizTransform
} | null>(null)
