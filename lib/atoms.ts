import { type Atom, atom } from "jotai"
import { atomWithStorage, selectAtom } from "jotai/utils"

import {
  isSameDirectorFrames,
  resolveDirectorFrames,
} from "@/lib/director-frames"
import {
  BURST_DEFINITIONS,
  DEFAULT_IMAGE_MODEL,
  DIRECTOR_DEFAULT_DURATION_SECONDS,
  FACE_VARIANT_COUNT,
  IMAGE_MODEL_IDS,
  type ImageModelId,
  MAX_CAST_SIZE,
  MAX_DIRECTOR_FRAMES,
  resolveCharacterLabel,
} from "@/lib/pipeline/constants"
import {
  characterAssetId,
  type PrevizSubject,
  propAssetId,
} from "@/lib/previz/layout"
import { briefDisablesStoryboard } from "@/lib/pipeline/shot-slots"
import type {
  BurstFrameSet,
  BurstId,
  BurstRun,
  BurstVideoResultItem,
  CastingRun,
  CharacterSheetResult,
  CharacterSheetStateEntry,
  CharacterVoice,
  DirectorChatAttachment,
  DirectorChatMessage,
  DirectorFrameRef,
  DirectorRun,
  DirectorTake,
  DirectorVariationNumber,
  DirectorVideoResultItem,
  ExtraCharacter,
  FaceVariantResultItem,
  PrevizState,
  PropSheet,
  ShotListItem,
  WorldState,
} from "@/lib/pipeline/types"
import { isRunInFlight } from "@/lib/runs/run-status"
import type { CastingThread } from "@/lib/storage"

/** Identifier for the ten pipeline step groups on the React Flow canvas. */
export type CanvasStepId =
  | "bursts"
  | "casting"
  | "director"
  | "previz"
  | "props"
  | "reference"
  | "scene"
  | "selects"
  | "sheets"
  | "shotList"
  | "world"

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
  /** For the Director step: 0-based chat-take row to frame (with the row above it) instead of the whole group. */
  directorTakeRow?: number
  /** Reason for the focus request (`"auto"` respects recent user pan/zoom; `"user"` always glides). */
  reason: "auto" | "user"
  /** Monotonic sequence counter so repeated requests to the same step still trigger. */
  seq: number
  /** Target step group to frame in the viewport. */
  stepId: CanvasStepId
}

/** Currently active thread ID in the studio sidebar. */
export const activeThreadIdAtom = atom<string>("default-thread")

/** Progressive state of the Burst Shooting Director run (`Burst A`–`Burst C`). */
export const burstRunAtom = atom<BurstRun | null>(null)

/** True while a burst run is staging, directing, or generating, so inputs it already consumed are locked. */
export const isBurstRunActiveAtom = selectAtom(burstRunAtom, (run) =>
  isRunInFlight(run)
)

/**
 * Editable "Shot on ..." look line the Scene Camera Analyst read from the scene
 * still. The Step 10 Epic Director builds its optics, light, and grade from it.
 * Empty until analysed, and the user may rewrite it.
 */
export const cameraLookLineAtom = atom<string>("")

/** Lifecycle of the Scene Camera Analyst's read of the active thread's scene still. */
export type SceneCameraReportStatus = "analyzing" | "error" | "idle"

/** Whether the scene still is being analysed, the analysis failed, or it is at rest. */
export const sceneCameraReportStatusAtom = atom<SceneCameraReportStatus>("idle")

/** Ordered shots of the Step 09 shot list, drafted by the Shot List Planner and edited by the user. */
export const shotListAtom = atom<ShotListItem[]>([])

/** Lifecycle of the Shot List Planner's draft for the active thread. */
export type ShotListStatus = "drafting" | "error" | "idle"

/** Whether the shot list is being drafted, the draft failed, or it is at rest. */
export const shotListStatusAtom = atom<ShotListStatus>("idle")

/** Message of the last failed shot list draft, or `null`. */
export const shotListErrorAtom = atom<string | null>(null)

/** Optional concept brief for the Step 10 Epic Director. */
export const directorBriefAtom = atom<string>("")

/** True while a written Director brief replaces the Shot List storyboard step. */
export const isStoryboardDisabledAtom = selectAtom(
  directorBriefAtom,
  briefDisablesStoryboard
)

/** When on, Step 10 saves the JSON + TXT prompts and skips rendering videos. */
export const directorPromptsOnlyAtom = atom<boolean>(false)

/** Setpiece duration in seconds (`15`, `20`, or `30`) for the Step 10 Epic Director. */
export const directorDurationAtom = atom<number>(
  DIRECTOR_DEFAULT_DURATION_SECONDS
)

/** Ordered `imageUrl`s of the Step 08 stills the user selected as Director references. */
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
 * Write-only helper atom that adds or removes a Step 08 still (by `imageUrl`)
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

/** Progressive state of the Epic Director run (two 480p Seedance 2.5 drafts). This run is Take 1. */
export const directorRunAtom = atom<DirectorRun | null>(null)

/** Takes rendered from the director chat, oldest first. Each is one or two drafts in its own canvas row. */
export const directorTakesAtom = atom<DirectorTake[]>([])

/** Structural identity of one chat take: what the canvas graph needs to place its tiles. */
export interface DirectorTakeSlotRef {
  id: string
  slots: DirectorVariationNumber[]
  takeNumber: number
}

/** `{ id, slots, takeNumber }` per take; unchanged while a draft inside a take streams its progress. */
export const directorTakeSlotsAtom = selectAtom(
  directorTakesAtom,
  (takes): DirectorTakeSlotRef[] =>
    takes.map((take) => ({
      id: take.id,
      slots: take.videos.map((video) => video.variationNumber),
      takeNumber: take.takeNumber,
    })),
  (a, b) =>
    a.length === b.length &&
    a.every((ref, index) => {
      const other = b[index]
      return (
        other !== undefined &&
        ref.id === other.id &&
        ref.takeNumber === other.takeNumber &&
        ref.slots.length === other.slots.length &&
        ref.slots.every((slot, i) => slot === other.slots[i])
      )
    })
)

/** Messages of the director chat for the active thread, oldest first. */
export const directorChatAtom = atom<DirectorChatMessage[]>([])

/**
 * Reply the director is writing right now. It lives outside `directorChatAtom`
 * so each streamed word re-renders the chat only, and the thread is saved once
 * when the reply is complete.
 */
export const directorChatReplyAtom = atom<DirectorChatMessage | null>(null)

/** Whether the director is writing a reply. */
export type DirectorChatStatus = "idle" | "streaming"

/** Lifecycle of the director chat's current reply. */
export const directorChatStatusAtom = atom<DirectorChatStatus>((get) =>
  get(directorChatReplyAtom) ? "streaming" : "idle"
)

/**
 * Global image model for casting portraits and character sheets, persisted in
 * `localStorage`. Reads validate against `IMAGE_MODEL_IDS` so a stale or
 * tampered value falls back to the default instead of breaking requests.
 */
export const imageModelAtom = atomWithStorage<ImageModelId>(
  "casting-director:image-model",
  DEFAULT_IMAGE_MODEL,
  {
    getItem: (key, initialValue) => {
      try {
        const stored = globalThis.localStorage?.getItem(key)
        if (typeof stored === "string") {
          const parsed: unknown = JSON.parse(stored)
          if (
            typeof parsed === "string" &&
            (IMAGE_MODEL_IDS as readonly string[]).includes(parsed)
          ) {
            return parsed as ImageModelId
          }
        }
      } catch {
        // Unavailable storage or malformed JSON: use the default.
      }
      return initialValue
    },
    setItem: (key, value) => {
      globalThis.localStorage?.setItem(key, JSON.stringify(value))
    },
    removeItem: (key) => {
      globalThis.localStorage?.removeItem(key)
    },
  }
)

/**
 * Whether character sheets draw a lime-green facial topology wireframe on the
 * Portrait panel. Persisted in `localStorage`. A stale or tampered value
 * falls back to on.
 */
export const facialWireframeAtom = atomWithStorage<boolean>(
  "casting-director:facial-wireframe",
  true,
  {
    getItem: (key, initialValue) => {
      try {
        const stored = globalThis.localStorage?.getItem(key)
        if (typeof stored === "string") {
          const parsed: unknown = JSON.parse(stored)
          if (typeof parsed === "boolean") return parsed
        }
      } catch {
        // Unavailable storage or malformed JSON: use the default.
      }
      return initialValue
    },
    setItem: (key, value) => {
      globalThis.localStorage?.setItem(key, JSON.stringify(value))
    },
    removeItem: (key) => {
      globalThis.localStorage?.removeItem(key)
    },
  }
)

/** Whether the right-hand director chat sidebar is open. */
export const directorChatOpenAtom = atom<boolean>(false)

/** True when the director replied while the chat sidebar was closed. */
export const directorChatUnreadAtom = atom<boolean>(false)

/** Opens (`true`), closes (`false`), or toggles (no argument) the director chat; opening clears the unread marker. */
export const toggleDirectorChatAtom = atom(null, (get, set, open?: boolean) => {
  const next = open ?? !get(directorChatOpenAtom)
  set(directorChatOpenAtom, next)
  if (next) set(directorChatUnreadAtom, false)
})

/** Drafts attached to the message the user is composing. */
export const directorChatAttachmentsAtom = atom<DirectorChatAttachment[]>([])

/** Counts requests to put the cursor in the chat composer, such as pressing Discuss on a tile. */
export const directorChatFocusSeqAtom = atom<number>(0)

/** Write-only helper atom that replaces one draft of a chat take, leaving every other draft untouched. */
export const patchDirectorTakeVideoAtom = atom(
  null,
  (
    get,
    set,
    payload: {
      takeId: string
      updater: (item: DirectorVideoResultItem) => DirectorVideoResultItem
      variationNumber: DirectorVariationNumber
    }
  ) => {
    set(
      directorTakesAtom,
      get(directorTakesAtom).map((take) =>
        take.id === payload.takeId
          ? {
              ...take,
              videos: take.videos.map((video) =>
                video.variationNumber === payload.variationNumber
                  ? payload.updater(video)
                  : video
              ),
            }
          : take
      )
    )
  }
)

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

/** Uploaded character voices for the active thread, keyed by cast slot (`1`–`15`). */
export const characterVoicesAtom = atom<Record<number, CharacterVoice>>({})

/** Voice upload progress per cast slot: absent when idle, so a tile only re-renders for its own upload. */
export interface CharacterVoiceUploadState {
  /** Why the last upload was refused, shown on the tile until the next attempt. */
  error?: string
  uploading: boolean
}

export const characterVoiceUploadsAtom = atom<
  Record<number, CharacterVoiceUploadState>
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

/** Previz world of the active thread: built meshes, layout, user edits, and the blocking frame. */
export const previzAtom = atom<PrevizState | null>(null)

/** True when previz builds fal 3D meshes; false keeps basic R3F shapes and never calls fal. Saved per thread. */
export const previzHighFidelityAtom = atom(false)

/** 3D world of the active thread (`06B · World`): Atlas operations, reviewed views, and the splat. */
export const worldAtom = atom<WorldState | null>(null)

/** True when the world is built as a refined splat (about $5, 15 to 25 minutes); false builds the Draft. Saved per thread. */
export const worldRefinedAtom = atom(false)

/** True when the scene still is sent to Chisel as a style reference. Saved per thread. */
export const worldMatchStillAtom = atom(true)

/** What the previz step has to build from right now: cast with a ready sheet, and included props. */
export interface PrevizSubjectsSnapshot {
  /** Cast members whose character sheet is not ready yet. */
  missingSheets: number
  subjects: PrevizSubject[]
}

export const previzSubjectsAtom = atom((get): PrevizSubjectsSnapshot => {
  const sheets = get(characterSheetsStateMapAtom)
  const subjects: PrevizSubject[] = []
  let missingSheets = 0

  for (const variantNumber of get(castVariantNumbersAtom)) {
    const entry = sheets[variantNumber]
    if (entry?.status === "ready" && entry.sheetImageUrl) {
      subjects.push({
        id: characterAssetId(variantNumber),
        kind: "character",
        label: resolveCharacterLabel(variantNumber, entry.label),
        sourceImageUrl: entry.sheetImageUrl,
      })
    } else {
      missingSheets += 1
    }
  }

  for (const prop of get(propSheetsAtom)) {
    if (!prop.isIncluded) continue
    subjects.push({
      id: propAssetId(prop.id),
      kind: "prop",
      label: prop.label.trim() || "Prop",
      sourceImageUrl: prop.imageUrl,
    })
  }

  return { missingSheets, subjects }
})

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
  (
    get,
    set,
    payload: {
      directorTakeRow?: number
      reason?: "auto" | "user"
      stepId: CanvasStepId
    }
  ) => {
    const prev = get(canvasFocusRequestAtom)
    set(canvasFocusRequestAtom, {
      directorTakeRow: payload.directorTakeRow,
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
const characterVoiceAtoms = new Map<number, Atom<CharacterVoice | undefined>>()
const characterVoiceUploadAtoms = new Map<
  number,
  Atom<CharacterVoiceUploadState | undefined>
>()
const burstItemAtoms = new Map<BurstId, Atom<BurstVideoResultItem | null>>()
const burstSelectsAtoms = new Map<BurstId, Atom<BurstFrameSet | null>>()
const directorItemAtoms = new Map<
  DirectorVariationNumber,
  Atom<DirectorVideoResultItem | null>
>()
const directorTakeItemAtoms = new Map<
  string,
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

  characterVoiceAtoms.set(
    n,
    selectAtom(characterVoicesAtom, (voices) => voices[n])
  )
  characterVoiceUploadAtoms.set(
    n,
    selectAtom(characterVoiceUploadsAtom, (uploads) => uploads[n])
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

for (const n of [1, 2] as const) {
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

/** Returns a stable atom selecting the uploaded voice for cast slot `variantNumber`. */
export function getCharacterVoiceAtom(
  variantNumber: number
): Atom<CharacterVoice | undefined> {
  return characterVoiceAtoms.get(variantNumber) ?? characterVoiceAtoms.get(1)!
}

/** Returns a stable atom selecting the voice upload state for cast slot `variantNumber`. */
export function getCharacterVoiceUploadAtom(
  variantNumber: number
): Atom<CharacterVoiceUploadState | undefined> {
  return (
    characterVoiceUploadAtoms.get(variantNumber) ??
    characterVoiceUploadAtoms.get(1)!
  )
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

/** Returns a stable atom selecting a single Epic Director draft (`1..2`) from `directorRunAtom`. */
export function getDirectorItemAtom(
  variationNumber: DirectorVariationNumber
): Atom<DirectorVideoResultItem | null> {
  return directorItemAtoms.get(variationNumber) ?? directorItemAtoms.get(1)!
}

/** Returns a stable atom selecting one draft (`1..2`) of a chat take from `directorTakesAtom`. */
export function getDirectorTakeItemAtom(
  takeId: string,
  variationNumber: DirectorVariationNumber
): Atom<DirectorVideoResultItem | null> {
  const key = `${takeId}:${variationNumber}`
  let cached = directorTakeItemAtoms.get(key)
  if (!cached) {
    cached = selectAtom(
      directorTakesAtom,
      (takes) =>
        takes
          .find((take) => take.id === takeId)
          ?.videos.find((item) => item.variationNumber === variationNumber) ??
        null
    )
    directorTakeItemAtoms.set(key, cached)
  }
  return cached
}

/**
 * Returns a stable atom selecting the 0-based selection order of the Step 08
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
