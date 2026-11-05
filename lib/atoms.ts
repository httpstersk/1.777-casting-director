import { type Atom, atom } from "jotai"
import { selectAtom } from "jotai/utils"

import {
  isSameDirectorFrames,
  resolveDirectorFrames,
} from "@/lib/director-frames"
import {
  BURST_DEFINITIONS,
  DIRECTOR_DEFAULT_DURATION_SECONDS,
  FACE_VARIANT_COUNT,
  MAX_CAST_SIZE,
  MAX_DIRECTOR_FRAMES,
} from "@/lib/pipeline/constants"
import type {
  BurstFrameSet,
  BurstId,
  BurstRun,
  BurstVideoResultItem,
  CastingRun,
  CharacterSheetResult,
  CharacterSheetStateEntry,
  DirectorFrameRef,
  DirectorRun,
  DirectorVariationNumber,
  DirectorVideoResultItem,
  ExtraCharacter,
  FaceVariantResultItem,
  PropSheet,
} from "@/lib/pipeline/types"
import type { CastingThread } from "@/lib/storage"

/** Identifier for the eight pipeline step groups on the React Flow canvas. */
export type CanvasStepId =
  | "bursts"
  | "casting"
  | "director"
  | "props"
  | "reference"
  | "scene"
  | "selects"
  | "sheets"

/** Summary metrics for background GPT Image 2.6 Sunburst character sheet generation. */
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

/** Programmatic camera focus target on the React Flow canvas. */
export interface CanvasFocusRequest {
  /** Reason for the focus request (`"auto"` respects recent user pan/zoom; `"user"` always glides). */
  reason: "auto" | "user"
  /** Monotonic sequence counter so repeated requests to the same step still trigger. */
  seq: number
  /** Target step group to frame in the viewport. */
  stepId: CanvasStepId
}

/** Currently active thread ID in the studio sidebar. */
export const activeThreadIdAtom = atom<string>("default-thread")

/** Progressive state of the Burst Shooting Director run (`Burst A`–`Burst F`). */
export const burstRunAtom = atom<BurstRun | null>(null)

/** True while a burst run is staging, directing, or generating, so inputs it already consumed are locked. */
export const isBurstRunActiveAtom = selectAtom(
  burstRunAtom,
  (run) =>
    run?.status === "waiting" ||
    run?.status === "directing" ||
    run?.status === "generating"
)

/**
 * Per-burst frame counts in the `07 · Selects` group (`A`..`F`).
 * Only changes when a row gains or loses frames, so status updates never rebuild the graph.
 */
export const burstSelectCountsAtom = selectAtom(
  burstRunAtom,
  (run): Record<BurstId, number> =>
    Object.fromEntries(
      BURST_DEFINITIONS.map((def) => [
        def.burstId,
        run?.selects?.[def.burstId]?.frames.length ?? 0,
      ])
    ) as Record<BurstId, number>,
  (a, b) => BURST_DEFINITIONS.every((def) => a[def.burstId] === b[def.burstId])
)

/** Optional concept brief for the Step 08 Epic Director. */
export const directorBriefAtom = atom<string>("")

/** Story progressions the Epic Director suggested for the Step 08 brief (empty until suggested). */
export const directorStoryIdeasAtom = atom<string[]>([])

/** Lifecycle of the Epic Director's story-idea suggestions for the active thread. */
export type DirectorStoryIdeasStatus = "drafting" | "error" | "idle"

/** Whether story ideas are being written, failed, or at rest (none yet or ready). */
export const directorStoryIdeasStatusAtom =
  atom<DirectorStoryIdeasStatus>("idle")

/** Setpiece duration in seconds (`15`, `20`, or `30`) for the Step 08 Epic Director. */
export const directorDurationAtom = atom<number>(
  DIRECTOR_DEFAULT_DURATION_SECONDS
)

/** Ordered `imageUrl`s of the Step 07 stills the user selected as Director references. */
export const directorFrameUrlsAtom = atom<string[]>([])

/**
 * Selected stills resolved against the live Frame Selects results, in
 * selection order. Stale selections (stills that no longer exist) are dropped.
 */
export const directorFramesAtom = selectAtom(
  atom((get): DirectorFrameRef[] =>
    resolveDirectorFrames(
      get(burstRunAtom)?.selects,
      get(directorFrameUrlsAtom)
    )
  ),
  (frames) => frames,
  isSameDirectorFrames
)

/** True once {@link MAX_DIRECTOR_FRAMES} stills are selected, so further additions are blocked. */
export const directorIsAtCapAtom = selectAtom(
  directorFramesAtom,
  (frames) => frames.length >= MAX_DIRECTOR_FRAMES
)

/**
 * Write-only helper atom that adds or removes a Step 07 still (by `imageUrl`)
 * from the Director's selection. Additions beyond {@link MAX_DIRECTOR_FRAMES}
 * are ignored, and stale selections are dropped on every write.
 */
export const toggleDirectorFrameAtom = atom(
  null,
  (get, set, imageUrl: string) => {
    const urls = get(directorFramesAtom).map((frame) => frame.imageUrl)
    if (urls.includes(imageUrl)) {
      set(
        directorFrameUrlsAtom,
        urls.filter((url) => url !== imageUrl)
      )
      return
    }
    if (urls.length >= MAX_DIRECTOR_FRAMES) return
    set(directorFrameUrlsAtom, [...urls, imageUrl])
  }
)

/** Progressive state of the Epic Director run (three 480p Seedance 2.5 drafts). */
export const directorRunAtom = atom<DirectorRun | null>(null)

/** Progressive state of the Face Variation Casting Director run (10 variants). */
export const castingRunAtom = atom<CastingRun | null>(null)

/**
 * Session-level "Skip casting" switch state in the Step 1 reference card.
 * Determines whether submitting calls `runCastingDirector` or `runDirectCast`,
 * and is restored from `castingRun?.isDirectCast` when a thread is loaded.
 *
 * Also drives the live Step 2 "skip" preview (dimmed group, idle tiles) the
 * instant the switch is flipped, ahead of and independent from any actual
 * run — see `step-group-node.tsx` / `variant-tile-node.tsx`.
 */
export const directCastModeAtom = atom<boolean>(false)

/** Persisted 16:9 Three-Panel Body Composite character sheets for the active thread, keyed by `variantNumber`. */
export const characterSheetsRecordAtom = atom<
  Record<number, CharacterSheetResult>
>({})

/** Live character sheet query status entries keyed by `variantNumber`, populated by `useCharacterSheetsQueries`. */
export const characterSheetsStateMapAtom = atom<
  Record<number, CharacterSheetStateEntry>
>({})

/** Whether IndexedDB thread history has finished its initial client hydration. */
export const isThreadsHydratedAtom = atom<boolean>(false)

/** Ordered prop sheets uploaded into the `05 · Props` group for the active thread. */
export const propSheetsAtom = atom<PropSheet[]>([])

/** Ordered prop sheet IDs; only changes when props are added, removed, or reordered. */
export const propSheetIdsAtom = selectAtom(
  propSheetsAtom,
  (sheets) => sheets.map((sheet) => sheet.id),
  (a, b) => a.length === b.length && a.every((id, index) => id === b[index])
)

/** Optional user-provided scene description / dramatic brief for Step 4. */
export const sceneBriefAtom = atom<string>("")

/** Filename of the uploaded 16:9 Scene Visual Still. */
export const sceneStillFileNameAtom = atom<string | null>(null)

/** Local `/generated/uploads/...` URL or base64 data URI of the uploaded 16:9 Scene Visual Still (`@Image 1`). */
export const sceneStillImageAtom = atom<string | null>(null)

/** Ordered list of 1-based variant numbers selected by the user in Step 2. */
export const selectedVariantNumbersAtom = atom<number[]>([])

/** Additional characters uploaded beside the main character, ordered by cast slot. */
export const extraCharactersAtom = atom<ExtraCharacter[]>([])

/** Structural identity of one additional character: what the canvas graph needs to place its nodes. */
export interface ExtraCharacterSlotRef {
  id: string
  slot: number
}

/** `{ id, slot }` per additional character; unchanged while a name is typed or an image is swapped. */
export const extraCharacterSlotsAtom = selectAtom(
  extraCharactersAtom,
  (characters): ExtraCharacterSlotRef[] =>
    characters.map(({ id, slot }) => ({ id, slot })),
  (a, b) =>
    a.length === b.length &&
    a.every(
      (ref, index) => ref.id === b[index]?.id && ref.slot === b[index]?.slot
    )
)

/**
 * Cast slots that feed Sheets, Bursts and Director: the main character's
 * selected variants first, then every additional character. This order is the
 * `@Image` order of the character sheets.
 */
export const castVariantNumbersAtom = selectAtom(
  atom((get) => [
    ...get(selectedVariantNumbersAtom),
    ...get(extraCharactersAtom).map((character) => character.slot),
  ]),
  (numbers) => numbers,
  (a, b) => a.length === b.length && a.every((num, index) => num === b[index])
)

/** Filename of the uploaded user selfie. */
export const selfieFileNameAtom = atom<string | null>(null)

/** Local `/generated/uploads/...` URL or base64 data URI of the uploaded user selfie (`Image 1`). */
export const selfieImageAtom = atom<string | null>(null)

/** Optional 1-line creative direction or world/era steering note for Step 1. */
export const steeringNotesAtom = atom<string>("")

/** Ordered list of all saved generation threads loaded from IndexedDB. */
export const threadsListAtom = atom<CastingThread[]>([])

/** Latest programmatic viewport focus request on the canvas. */
export const canvasFocusRequestAtom = atom<CanvasFocusRequest | null>(null)

/** Write-only helper atom to enqueue a canvas focus request. */
export const requestCanvasFocusAtom = atom(
  null,
  (get, set, payload: { reason?: "auto" | "user"; stepId: CanvasStepId }) => {
    const prev = get(canvasFocusRequestAtom)
    set(canvasFocusRequestAtom, {
      reason: payload.reason ?? "user",
      seq: (prev?.seq ?? 0) + 1,
      stepId: payload.stepId,
    })
  }
)

// ---------------------------------------------------------------------------
// Per-tile selector atoms (prevent cross-tile re-renders during streaming)
// ---------------------------------------------------------------------------

const variantItemAtoms = new Map<number, Atom<FaceVariantResultItem | null>>()
const variantSelectedAtoms = new Map<number, Atom<boolean>>()
const sheetStateEntryAtoms = new Map<
  number,
  Atom<CharacterSheetStateEntry | undefined>
>()
const burstItemAtoms = new Map<BurstId, Atom<BurstVideoResultItem | null>>()
const burstSelectsAtoms = new Map<BurstId, Atom<BurstFrameSet | null>>()
const directorItemAtoms = new Map<
  DirectorVariationNumber,
  Atom<DirectorVideoResultItem | null>
>()
const directorFrameOrderAtoms = new Map<string, Atom<number>>()

for (let n = 1; n <= MAX_CAST_SIZE; n += 1) {
  variantItemAtoms.set(
    n,
    selectAtom(
      castingRunAtom,
      (run) => run?.variants.find((item) => item.variantNumber === n) ?? null
    )
  )

  if (n <= FACE_VARIANT_COUNT) {
    variantSelectedAtoms.set(
      n,
      selectAtom(selectedVariantNumbersAtom, (nums) => nums.includes(n))
    )
  }

  sheetStateEntryAtoms.set(
    n,
    selectAtom(characterSheetsStateMapAtom, (map) => map[n])
  )
}

for (const def of BURST_DEFINITIONS) {
  burstItemAtoms.set(
    def.burstId,
    selectAtom(
      burstRunAtom,
      (run) => run?.bursts.find((item) => item.burstId === def.burstId) ?? null
    )
  )

  burstSelectsAtoms.set(
    def.burstId,
    selectAtom(burstRunAtom, (run) => run?.selects?.[def.burstId] ?? null)
  )
}

for (const n of [1, 2, 3] as const) {
  directorItemAtoms.set(
    n,
    selectAtom(
      directorRunAtom,
      (run) => run?.videos.find((item) => item.variationNumber === n) ?? null
    )
  )
}

/** Returns a stable atom selecting a single variant (`1..10`) from `castingRunAtom`. */
export function getVariantItemAtom(
  variantNumber: number
): Atom<FaceVariantResultItem | null> {
  return variantItemAtoms.get(variantNumber) ?? variantItemAtoms.get(1)!
}

/** Returns a stable atom selecting whether `variantNumber` is in `selectedVariantNumbersAtom`. */
export function getVariantSelectedAtom(variantNumber: number): Atom<boolean> {
  return variantSelectedAtoms.get(variantNumber) ?? variantSelectedAtoms.get(1)!
}

/** Returns a stable atom selecting the character sheet status entry for `variantNumber`. */
export function getSheetStateEntryAtom(
  variantNumber: number
): Atom<CharacterSheetStateEntry | undefined> {
  return sheetStateEntryAtoms.get(variantNumber) ?? sheetStateEntryAtoms.get(1)!
}

const extraCharacterAtoms = new Map<string, Atom<ExtraCharacter | null>>()
const extraCharacterBySlotAtoms = new Map<number, Atom<ExtraCharacter | null>>()
const extraCharacterIndexAtoms = new Map<string, Atom<number>>()

/** Returns a stable atom selecting one additional character by `id`. */
export function getExtraCharacterAtom(id: string): Atom<ExtraCharacter | null> {
  let cached = extraCharacterAtoms.get(id)
  if (!cached) {
    cached = selectAtom(
      extraCharactersAtom,
      (characters) => characters.find((item) => item.id === id) ?? null
    )
    extraCharacterAtoms.set(id, cached)
  }
  return cached
}

/** Returns a stable atom selecting the additional character that holds cast `slot`, if any. */
export function getExtraCharacterBySlotAtom(
  slot: number
): Atom<ExtraCharacter | null> {
  let cached = extraCharacterBySlotAtoms.get(slot)
  if (!cached) {
    cached = selectAtom(
      extraCharactersAtom,
      (characters) => characters.find((item) => item.slot === slot) ?? null
    )
    extraCharacterBySlotAtoms.set(slot, cached)
  }
  return cached
}

/**
 * Returns a stable atom selecting the 0-based `@Image` position of an
 * additional character within the whole cast (after the main character's
 * selected variants), or `-1` when it no longer exists.
 */
export function getExtraCharacterCastIndexAtom(id: string): Atom<number> {
  let cached = extraCharacterIndexAtoms.get(id)
  if (!cached) {
    cached = atom((get) => {
      const slot = get(extraCharactersAtom).find((item) => item.id === id)?.slot
      return slot === undefined ? -1 : get(castVariantNumbersAtom).indexOf(slot)
    })
    extraCharacterIndexAtoms.set(id, cached)
  }
  return cached
}

const propSheetAtoms = new Map<string, Atom<PropSheet | null>>()

/** Returns a stable atom selecting a single prop sheet by `id` from `propSheetsAtom`. */
export function getPropSheetAtom(id: string): Atom<PropSheet | null> {
  let cached = propSheetAtoms.get(id)
  if (!cached) {
    cached = selectAtom(
      propSheetsAtom,
      (sheets) => sheets.find((sheet) => sheet.id === id) ?? null
    )
    propSheetAtoms.set(id, cached)
  }
  return cached
}

/** Returns a stable atom selecting a single burst clip (`A..F`) from `burstRunAtom`. */
export function getBurstItemAtom(
  burstId: BurstId
): Atom<BurstVideoResultItem | null> {
  return burstItemAtoms.get(burstId) ?? burstItemAtoms.get("A")!
}

/** Returns a stable atom selecting a single burst's Frame Selects Editor result (`A..F`). */
export function getBurstSelectsAtom(
  burstId: BurstId
): Atom<BurstFrameSet | null> {
  return burstSelectsAtoms.get(burstId) ?? burstSelectsAtoms.get("A")!
}

/** Returns a stable atom selecting a single Epic Director draft (`1..3`) from `directorRunAtom`. */
export function getDirectorItemAtom(
  variationNumber: DirectorVariationNumber
): Atom<DirectorVideoResultItem | null> {
  return directorItemAtoms.get(variationNumber) ?? directorItemAtoms.get(1)!
}

/**
 * Returns a stable atom selecting the 0-based selection order of the Step 07
 * still at `imageUrl` among the Director's selected stills, or `-1` when unselected.
 */
export function getDirectorFrameOrderAtom(imageUrl: string): Atom<number> {
  let cached = directorFrameOrderAtoms.get(imageUrl)
  if (!cached) {
    cached = selectAtom(directorFramesAtom, (frames) =>
      frames.findIndex((frame) => frame.imageUrl === imageUrl)
    )
    directorFrameOrderAtoms.set(imageUrl, cached)
  }
  return cached
}
