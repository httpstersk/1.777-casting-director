import { atom } from "jotai"

import type {
  BurstVideosBatchOutput,
  CharacterSheetResult,
  FaceVariantsBatchOutput,
  WorkflowStage,
} from "@/lib/pipeline/types"
import type { CastingThread } from "@/lib/storage"

/** Summary metrics for background GPT Image 2.5 Sunburst character sheet generation. */
export interface CharacterSheetsProgress {
  /** Number of selected character sheets that have finished generating. */
  completed: number
  /** Number of selected character sheets that encountered an error. */
  errored: number
  /** True when at least one variant is selected and every selected variant has a ready sheet. */
  isAllReady: boolean
  /** Number of selected character sheets currently generating in the background. */
  pending: number
  /** Total number of selected variants. */
  total: number
}

/** Media item currently open in the full-resolution lightbox dialog. */
export interface InspectedMediaItem {
  /** Aspect ratio hint for framing the preview inside the modal. */
  aspectRatio: "16:9" | "3:4"
  /** Optional subtitle or metadata summary. */
  caption?: string
  /** Optional prompt used to generate this asset. */
  prompt?: string
  /** Image source URL or data URI. */
  src: string
  /** Primary title displayed in the lightbox header. */
  title: string
}

/** Currently active thread ID in the studio sidebar. */
export const activeThreadIdAtom = atom<string>("default-thread")

/** Completed output from the Burst Shooting Director agent (`Burst A`–`Burst F`). */
export const burstResultAtom = atom<BurstVideosBatchOutput | null>(null)

/** Live progress label while waiting for character sheets or Seedance 2.5 bursts. */
export const burstStatusMessageAtom = atom<string | null>(null)

/** Completed output from the Face Variation Casting Director agent (10 variants). */
export const castingResultAtom = atom<FaceVariantsBatchOutput | null>(null)

/** Persisted 16:9 Three-Panel Body Composite character sheets for the active thread, keyed by `variantNumber`. */
export const characterSheetsRecordAtom = atom<
  Record<number, CharacterSheetResult>
>({})

/** Media item currently inspected in the full-screen modal lightbox. */
export const inspectedMediaAtom = atom<InspectedMediaItem | null>(null)

/** Whether IndexedDB thread history has finished its initial client hydration. */
export const isThreadsHydratedAtom = atom<boolean>(false)

/** Optional user-provided scene description / dramatic brief for Step 4. */
export const sceneBriefAtom = atom<string>("")

/** Filename of the uploaded 16:9 Scene Visual Still. */
export const sceneStillFileNameAtom = atom<string | null>(null)

/** Local `/generated/uploads/...` URL or base64 data URI of the uploaded 16:9 Scene Visual Still (`@Image 1`). */
export const sceneStillImageAtom = atom<string | null>(null)

/** Ordered list of 1-based variant numbers selected by the user in Step 3. */
export const selectedVariantNumbersAtom = atom<number[]>([])

/** Filename of the uploaded user selfie. */
export const selfieFileNameAtom = atom<string | null>(null)

/** Local `/generated/uploads/...` URL or base64 data URI of the uploaded user selfie (`Image 1`). */
export const selfieImageAtom = atom<string | null>(null)

/** Optional 1-line creative direction or world/era steering note for Step 1. */
export const steeringNotesAtom = atom<string>("")

/** Ordered list of all saved generation threads loaded from IndexedDB. */
export const threadsListAtom = atom<CastingThread[]>([])

/** Active view stage in the 6-step casting and burst shooting studio. */
export const workflowStageAtom = atom<WorkflowStage>("selfie")
