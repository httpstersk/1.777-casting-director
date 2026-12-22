import { type Atom, atom } from "jotai"
import { atomWithStorage, selectAtom } from "jotai/utils"

import {
  isSameDirectorFrames,
  resolveDirectorFrames,
} from "@/lib/director-frames"
import {
  type AgentProviderId,
  BURST_DEFINITIONS,
  type BurstVideoResolution,
  type CastingVividness,
  DEFAULT_BURST_VIDEO_RESOLUTION,
  DEFAULT_CASTING_VIVIDNESS,
  DEFAULT_DIRECTOR_TECHNIQUE,
  DEFAULT_ENABLED_BURST_IDS,
  DEFAULT_IMAGE_MODEL,
  DEFAULT_VIDEO_MODEL,
  DEFAULT_VIDEO_SHEET_RESOLUTION,
  DIRECTOR_DEFAULT_DURATION_SECONDS,
  type DirectorTechniqueId,
  type DirectorTechniqueSelection,
  FACE_VARIANT_COUNT,
  type ImageModelId,
  isAgentProviderId,
  isImageModelId,
  isVideoModelId,
  MAX_CAST_SIZE,
  MAX_CHARACTER_VOICES,
  MAX_DIRECTOR_FRAMES,
  resolveCharacterLabel,
  resolveDirectorTechnique,
  SHOT_LIST_GRID_COLS,
  sortBurstIds,
  type VideoModelId,
} from "@/lib/pipeline/constants"
import {
  isCapabilityAvailable,
  resolveImageModelForProvider,
  resolveVideoModelForProvider,
} from "@/lib/pipeline/providers/availability"
import {
  DEFAULT_MEDIA_PROVIDER,
  isMediaProviderId,
  type MediaProviderId,
} from "@/lib/pipeline/providers/provider-ids"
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
  CharacterVideoSheet,
  CharacterVoice,
  CharacterVoiceAudition,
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
  SceneMoodBoardContribution,
  ShotListItem,
  UploadedCharacterSheet,
} from "@/lib/pipeline/types"
import { isRunInFlight } from "@/lib/runs/run-machine"
import type { StudioGuideMode } from "@/lib/studio-guide"
import { DEFAULT_THREAD_TITLE } from "@/lib/storage/thread-types"
import type { CastingThread } from "@/lib/storage"

/** Identifier for the eleven pipeline step groups on the React Flow canvas. */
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
  | "videoSheets"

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

/** Progressive state of the Burst Shooting Director run (`Burst A`–`Burst F`). */
export const burstRunAtom = atom<BurstRun | null>(null)

/** Output resolution (`480p`, `720p`, `1080p`, or `4k`) selected in Step 07 · Bursts. */
export const burstResolutionAtom = atom<BurstVideoResolution>(
  DEFAULT_BURST_VIDEO_RESOLUTION
)

/** Enabled burst method IDs (`A`–`F`) selected in Step 04 · Scene. Only Framing (`E`) is active by default. */
export const enabledBurstIdsAtom = atom<BurstId[]>([
  ...DEFAULT_ENABLED_BURST_IDS,
])

/** Toggles one burst method (`A`–`F`) on or off while keeping canonical alphabetical order. */
export const toggleBurstMethodAtom = atom(
  null,
  (get, set, payload: { burstId: BurstId; checked?: boolean }) => {
    const current = get(enabledBurstIdsAtom)
    const isEnabled = current.includes(payload.burstId)
    const nextEnabled = payload.checked ?? !isEnabled
    if (nextEnabled === isEnabled) return
    const next = nextEnabled
      ? sortBurstIds([...current, payload.burstId])
      : current.filter((id) => id !== payload.burstId)
    set(enabledBurstIdsAtom, next)
  }
)

/**
 * Ordered burst IDs shown as rows in `08 · Selects`: the union of enabled
 * burst methods and any bursts present in the current run (so existing selects
 * stay visible if a method is toggled off before reshooting), falling back to
 * {@link DEFAULT_ENABLED_BURST_IDS} when none are active.
 */
export const selectRowBurstIdsAtom = selectAtom(
  atom((get): BurstId[] => {
    const enabled = get(enabledBurstIdsAtom)
    const run = get(burstRunAtom)
    const fromRun = run?.bursts.map((burst) => burst.burstId) ?? []
    const fromSelects = Object.keys(run?.selects ?? {}) as BurstId[]
    const combined = sortBurstIds([...enabled, ...fromRun, ...fromSelects])
    return combined.length > 0 ? combined : [...DEFAULT_ENABLED_BURST_IDS]
  }),
  (ids) => ids,
  (a, b) => a.length === b.length && a.every((id, index) => id === b[index])
)

/** True while a burst run is staging, directing, or generating, so inputs it already consumed are locked. */
export const isBurstRunActiveAtom = selectAtom(burstRunAtom, (run) =>
  isRunInFlight(run)
)

/** Number of character sheets captured on the current burst run's inputs. */
export const burstSheetCountAtom = selectAtom(
  burstRunAtom,
  (run) => run?.inputs?.characterSheets.length ?? 0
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

/** Number of shots currently in the Step 10 storyboard. */
export const shotListLengthAtom = selectAtom(shotListAtom, (shots) => shots.length)

/** Structural row count (`1` or `2`) of the Step 10 storyboard grid; drives group height without rebuilding on edits. */
export const shotListRowCountAtom = selectAtom(shotListAtom, (shots) =>
  shots.length > SHOT_LIST_GRID_COLS ? 2 : 1
)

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

/** Prompting technique selection (`"auto"`, `"scene-director-seedance"`, or `"scene-director-muse"`) for Step 11 · Director. */
export const directorTechniqueAtom = atom<DirectorTechniqueSelection>(
  DEFAULT_DIRECTOR_TECHNIQUE
)

/** Concrete Director prompting technique resolved against the active video model when `"auto"` is selected. */
export const effectiveDirectorTechniqueAtom = atom<DirectorTechniqueId>((get) =>
  resolveDirectorTechnique(
    get(effectiveVideoModelAtom),
    get(directorTechniqueAtom)
  )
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

/** Progressive state of the Epic Director run (two directed videos). This run is Take 1. */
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

/** True when the director chat has at least one non-note message or an active reply. */
export const hasDirectorConversationAtom = atom<boolean>(
  (get) =>
    Boolean(get(directorChatReplyAtom)) ||
    get(directorChatAtom).some((message) => message.role !== "note")
)

/** Next take number to display on an unrendered revision proposal card. */
export const nextDirectorTakeNumberAtom = atom<number>((get) => {
  const takes = get(directorTakesAtom)
  return takes.length === 0
    ? 2
    : Math.max(1, ...takes.map((item) => item.takeNumber)) + 1
})

function createValidatedStorage<T>(isValid: (value: unknown) => value is T) {
  const getItem = (key: string, initialValue: T): T => {
    try {
      const stored = globalThis.localStorage?.getItem(key)
      if (typeof stored === "string") {
        const parsed: unknown = JSON.parse(stored)
        if (isValid(parsed)) return parsed
      }
    } catch {
      // Unavailable storage or malformed JSON: use the default.
    }
    return initialValue
  }

  return {
    getItem,
    removeItem: (key: string): void => {
      try {
        globalThis.localStorage?.removeItem(key)
      } catch {
        // Ignore unavailable storage.
      }
    },
    setItem: (key: string, value: T): void => {
      try {
        globalThis.localStorage?.setItem(key, JSON.stringify(value))
      } catch {
        // Ignore unavailable storage.
      }
    },
    subscribe: (
      key: string,
      callback: (value: T) => void,
      initialValue: T
    ): (() => void) => {
      if (typeof window === "undefined") return () => {}
      const listener = (event: StorageEvent) => {
        if (event.storageArea !== window.localStorage || event.key !== key) {
          return
        }
        callback(getItem(key, initialValue))
      }
      window.addEventListener("storage", listener)
      return () => window.removeEventListener("storage", listener)
    },
  }
}

const isBoolean = (value: unknown): value is boolean =>
  typeof value === "boolean"

/**
 * Optional client-side override for the studio agent backend (`openai` API vs.
 * local `codex` app-server), persisted in `localStorage`. `null` defers to the
 * server's `AGENT_PROVIDER` default.
 */
export const agentProviderAtom = atomWithStorage<AgentProviderId | null>(
  "casting-director:agent-provider",
  null,
  createValidatedStorage(
    (value): value is AgentProviderId | null =>
      value === null || isAgentProviderId(value)
  )
)

/**
 * Global image model for casting portraits, character sheets, and 3D previz
 * front renders, persisted in `localStorage`. Reads validate via
 * {@link isImageModelId} so a stale or tampered value falls back to
 * {@link DEFAULT_IMAGE_MODEL} instead of breaking requests.
 */
export const imageModelAtom = atomWithStorage<ImageModelId>(
  "casting-director:image-model",
  DEFAULT_IMAGE_MODEL,
  createValidatedStorage(isImageModelId)
)

/**
 * Global video model for Step 07 multi-camera bursts and Step 10 Epic Director
 * renders, persisted in `localStorage`. Reads validate via {@link isVideoModelId}
 * so a stale or tampered value falls back to {@link DEFAULT_VIDEO_MODEL}
 * instead of breaking requests.
 */
export const videoModelAtom = atomWithStorage<VideoModelId>(
  "casting-director:video-model",
  DEFAULT_VIDEO_MODEL,
  createValidatedStorage(isVideoModelId)
)

/**
 * Whether character sheets draw a lime-green facial topology wireframe on the
 * Portrait panel. Persisted in `localStorage`. A stale or tampered value
 * falls back to on.
 */
export const facialWireframeAtom = atomWithStorage<boolean>(
  "casting-director:facial-wireframe",
  true,
  createValidatedStorage(isBoolean)
)

/**
 * Whether Step 03 character sheets inherit lighting from the uploaded Step 04
 * scene image instead of using default Cinematic Studio lighting. Persisted
 * per thread in IndexedDB.
 */
export const sheetInheritSceneLightingAtom = atom<boolean>(false)

/**
 * Whether quiet contextual hints appear above each step group on the canvas.
 * Persisted in `localStorage`. Defaults to on so first-time and returning users
 * can read the pipeline at a glance, and can be toggled off from the Studio Guide.
 */
export const canvasHintsVisibleAtom = atomWithStorage<boolean>(
  "casting-director:canvas-hints",
  true,
  createValidatedStorage(isBoolean)
)

/** Whether the top-bar provider API key settings popover is currently open. */
export const providerKeyPopoverOpenAtom = atom<boolean>(false)

/**
 * Global media provider (fal, Replicate, or Pika API) that renders every image,
 * video, and voice request, persisted in `localStorage`. Stale values fall back to fal.
 */
export const mediaProviderAtom = atomWithStorage<MediaProviderId>(
  "casting-director:media-provider",
  DEFAULT_MEDIA_PROVIDER,
  createValidatedStorage(isMediaProviderId)
)

/**
 * Every `localStorage`-backed preference. They start at their defaults so the
 * first client render matches the server HTML, and load the stored value once
 * mounted. `PersistedPreferencesBridge` keeps them all mounted so imperative
 * `store.get` reads see the stored values too.
 */
export const persistedPreferenceAtoms = [
  agentProviderAtom,
  imageModelAtom,
  videoModelAtom,
  facialWireframeAtom,
  canvasHintsVisibleAtom,
  mediaProviderAtom,
] as const

/**
 * The image model requests actually use: the stored choice, or the first
 * model the active provider offers. The stored choice is kept, so switching
 * back to a provider that has it restores it.
 */
export const effectiveImageModelAtom = atom((get) =>
  resolveImageModelForProvider(get(mediaProviderAtom), get(imageModelAtom))
)

/** The video model requests actually use. See {@link effectiveImageModelAtom}. */
export const effectiveVideoModelAtom = atom((get) =>
  resolveVideoModelForProvider(get(mediaProviderAtom), get(videoModelAtom))
)

/** Provider-level features the active provider offers (previz meshes, voices, draft upscale). */
export const providerCapabilitiesAtom = atom((get) => {
  const provider = get(mediaProviderAtom)
  return {
    draftUpscale: isCapabilityAvailable(provider, "draftUpscale"),
    previzMesh: isCapabilityAvailable(provider, "previzMesh"),
    voiceCleanup: isCapabilityAvailable(provider, "voiceCleanup"),
    voiceDesign: isCapabilityAvailable(provider, "voiceDesign"),
  }
})

/**
 * High-fidelity previz as requests use it: the stored choice, forced off while
 * the active provider cannot build meshes (the previz falls back to basic shapes).
 */
export const effectivePrevizHighFidelityAtom = atom(
  (get) =>
    get(previzHighFidelityAtom) && get(providerCapabilitiesAtom).previzMesh
)

/** Whether the Studio Guide modal is currently open. */
export const studioGuideOpenAtom = atom<boolean>(false)

/** Opening context for the Studio Guide modal (first-time welcome, refresher, or manual). */
export const studioGuideModeAtom = atom<StudioGuideMode>("manual")

/** Convenience write-only atom to open the Studio Guide in a specific mode. */
export const openStudioGuideAtom = atom(
  null,
  (_get, set, mode: StudioGuideMode = "manual") => {
    set(studioGuideModeAtom, mode)
    set(studioGuideOpenAtom, true)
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

/** Progressive state of the Face Variation Casting Director run (10 variants). */
export const castingRunAtom = atom<CastingRun | null>(null)

/** True while a casting run is staging, directing, or generating, so inputs it already consumed are locked. */
export const isCastingRunActiveAtom = selectAtom(castingRunAtom, (run) =>
  isRunInFlight(run)
)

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

/** Uploaded or designed character voices for the active thread, keyed by cast slot (`1`–`21`). */
export const characterVoicesAtom = atom<Record<number, CharacterVoice>>({})

/** True once the thread holds {@link MAX_CHARACTER_VOICES} voices. */
export const isVoiceLimitReachedAtom = selectAtom(
  characterVoicesAtom,
  (voices) => Object.keys(voices).length >= MAX_CHARACTER_VOICES
)

/** Seed Audio 1.5 voice audition sets (3 options per cast slot) for Step 04 · Video Sheets. */
export const voiceAuditionsAtom = atom<Record<number, CharacterVoiceAudition>>(
  {}
)

/** Per-character 10s split-screen Video Sheets (left: talking close-up, right: simultaneous silent full-body turnaround) keyed by cast slot. */
export const characterVideoSheetsAtom = atom<
  Record<number, CharacterVideoSheet>
>({})

/** Per-character signature moves / performance notes entered in Step 04 · Video Sheets, keyed by cast slot. */
export const characterPerformanceNotesAtom = atom<Record<number, string>>({})

/** Per-character voice accent overrides adjusted in Step 05 · Video Sheets, keyed by cast slot. */
export const characterVoiceAccentsAtom = atom<Record<number, string>>({})

/** Output resolution (`480p`, `720p`, `1080p`, or `4k`) selected in Step 04 · Video Sheets. */
export const videoSheetResolutionAtom = atom<BurstVideoResolution>(
  DEFAULT_VIDEO_SHEET_RESOLUTION
)

/** Voice upload/enhancement progress per cast slot: absent when idle, so a tile only re-renders for its own slot. */
export interface CharacterVoiceUploadState {
  /** Why the last upload or enhancement failed, shown on the tile until the next attempt. */
  error?: string
  /** Active server operation while `uploading` is true (`"converting"` when omitted). */
  phase?: "converting" | "enhancing"
  uploading: boolean
}

export const characterVoiceUploadsAtom = atom<
  Record<number, CharacterVoiceUploadState>
>({})

/** Live character sheet query status entries keyed by `variantNumber`, populated by `useCharacterSheetsQueries`. */
export const characterSheetsStateMapAtom = atom<
  Record<number, CharacterSheetStateEntry>
>({})

/** Per-thread counters that distinguish intentionally restarted character-sheet generations in the same slot. */
export const characterSheetGenerationAttemptsAtom = atom<
  Record<string, Record<number, number>>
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

/** What the previz step has to build from right now: cast with a ready sheet, and included props. */
export interface PrevizSubjectsSnapshot {
  /** Cast members whose character sheet is not ready yet. */
  missingSheets: number
  subjects: PrevizSubject[]
}

function isSamePrevizSubjects(
  a: PrevizSubjectsSnapshot,
  b: PrevizSubjectsSnapshot
): boolean {
  return (
    a.missingSheets === b.missingSheets &&
    a.subjects.length === b.subjects.length &&
    a.subjects.every(
      (item, index) =>
        item.id === b.subjects[index]?.id &&
        item.kind === b.subjects[index]?.kind &&
        item.label === b.subjects[index]?.label &&
        item.sourceImageUrl === b.subjects[index]?.sourceImageUrl
    )
  )
}

const rawPrevizSubjectsAtom = atom((get): PrevizSubjectsSnapshot => {
  const sheets = get(characterSheetsStateMapAtom)
  const cast = get(castVariantNumbersAtom)
  const characters = cast.flatMap((variantNumber): PrevizSubject[] => {
    const entry = sheets[variantNumber]
    if (entry?.status !== "ready" || !entry.sheetImageUrl) return []
    return [
      {
        id: characterAssetId(variantNumber),
        kind: "character",
        label: resolveCharacterLabel(variantNumber, entry.label),
        sourceImageUrl: entry.sheetImageUrl,
      },
    ]
  })
  const props = get(propSheetsAtom).flatMap((prop): PrevizSubject[] =>
    prop.isIncluded
      ? [
          {
            id: propAssetId(prop.id),
            kind: "prop",
            label: prop.label.trim() || "Prop",
            sourceImageUrl: prop.imageUrl,
          },
        ]
      : []
  )

  return {
    missingSheets: cast.length - characters.length,
    subjects: [...characters, ...props],
  }
})

export const previzSubjectsAtom = selectAtom(
  rawPrevizSubjectsAtom,
  (snapshot) => snapshot,
  isSamePrevizSubjects
)

/** Optional user-provided scene description, dramatic brief, or full verbatim screenplay scene for Step 6. */
export const sceneBriefAtom = atom<string>("")

/** Optional user look note (up to 600 chars) injected as `DIRECTOR NOTES:` in Burst G Scene Digest. */
export const sceneDirectorNotesAtom = atom<string>("")

/** Ordered scene reference image URLs or data URIs (`1` location still or `2`–`6` mood board refs; index `0` is primary). */
export const sceneImagesAtom = atom<string[]>([])

/** Filename of the primary uploaded 16:9 Scene Visual Still. */
export const sceneStillFileNameAtom = atom<string | null>(null)

/** Primary uploaded 16:9 Scene Visual Still (`@Image 1`), derived from {@link sceneImagesAtom}. */
export const sceneStillImageAtom = atom<string | null>(
  (get) => get(sceneImagesAtom)[0] ?? null
)

/** True when Step 06 · Scene holds 2 or more images and operates in Mood Board mode. */
export const isSceneMoodBoardAtom = atom<boolean>(
  (get) => get(sceneImagesAtom).length > 1
)

/** AI-synthesized or user-edited blended visual style description for Mood Board mode. */
export const sceneStyleBlendAtom = atom<string>("")

/** Per-image visual contribution roles read by the Scene Mood Board Analyst. */
export const sceneStyleRolesAtom = atom<SceneMoodBoardContribution[]>([])

/** Ordered list of 1-based variant numbers selected by the user in Step 2. */
export const selectedVariantNumbersAtom = atom<number[]>([])

/** Additional characters uploaded beside the main character, ordered by cast slot. */
export const extraCharactersAtom = atom<ExtraCharacter[]>([])

/** User-uploaded character sheets added directly in Step 03 · Sheets, ordered by cast slot. */
export const uploadedCharacterSheetsAtom = atom<UploadedCharacterSheet[]>([])

/** Structural identity of one additional character: what the canvas graph needs to place its nodes. */
export interface ExtraCharacterSlotRef {
  id: string
  slot: number
}

/** Structural identity of one uploaded character sheet: what the canvas graph needs to place its nodes. */
export interface UploadedCharacterSheetSlotRef {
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

/** `{ id, slot }` per uploaded character sheet; unchanged while a name is typed or an image is swapped. */
export const uploadedCharacterSheetSlotsAtom = selectAtom(
  uploadedCharacterSheetsAtom,
  (sheets): UploadedCharacterSheetSlotRef[] =>
    sheets.map(({ id, slot }) => ({ id, slot })),
  (a, b) =>
    a.length === b.length &&
    a.every(
      (ref, index) => ref.id === b[index]?.id && ref.slot === b[index]?.slot
    )
)

/**
 * Cast slots that feed Sheets, Previz, Bursts and Director: the main
 * character's selected variants first, then additional characters, then
 * user-uploaded character sheets. This order is the `@Image` order of the
 * character sheets.
 */
export const castVariantNumbersAtom = selectAtom(
  atom((get) => [
    ...get(selectedVariantNumbersAtom),
    ...get(extraCharactersAtom).map((character) => character.slot),
    ...get(uploadedCharacterSheetsAtom).map((sheet) => sheet.slot),
  ]),
  (numbers) => numbers,
  (a, b) => a.length === b.length && a.every((num, index) => num === b[index])
)

/** Filename of the primary uploaded user selfie. */
export const selfieFileNameAtom = atom<string | null>(null)

/** Ordered local `/generated/uploads/...` URLs or data URIs of uploaded reference portraits for the main subject (`1`–`5`, index `0` is primary). */
export const selfieImagesAtom = atom<string[]>([])

/** Primary uploaded user selfie (`Image 1`), derived from {@link selfieImagesAtom}. */
export const selfieImageAtom = atom<string | null>(
  (get) => get(selfieImagesAtom)[0] ?? null
)

/** Vividness / avant-gardeness tier (`low`, `medium`, or `high`) for Step 01 · Reference casting. */
export const castingVividnessAtom = atom<CastingVividness>(
  DEFAULT_CASTING_VIVIDNESS
)

/** Optional 1-line creative direction or world/era steering note for Step 1. */
export const steeringNotesAtom = atom<string>("")

/** Optional wardrobe reference image URLs or data URIs for the main character in Step 1. */
export const wardrobeImagesAtom = atom<string[]>([])

/** Optional text notes describing the main character's wardrobe in Step 1. */
export const wardrobeNotesAtom = atom<string>("")

/** Key identifying the main character's wardrobe analysis slot in {@link wardrobeAnalyzingKeysAtom}. */
export const MAIN_WARDROBE_ANALYSIS_KEY = "main" as const

/** Map of wardrobe analysis keys (`"main"` or an extra character `id`) currently being read by vision. */
export const wardrobeAnalyzingKeysAtom = atom<Record<string, boolean>>({})

/** Ordered list of all saved generation threads loaded from IndexedDB. */
export const threadsListAtom = atom<CastingThread[]>([])

/** Title of the currently active thread, falling back to the default label. */
export const activeThreadTitleAtom = atom<string>((get) => {
  const activeId = get(activeThreadIdAtom)
  return (
    get(threadsListAtom).find((thread) => thread.id === activeId)?.title ??
    DEFAULT_THREAD_TITLE
  )
})

/** True when any saved thread already holds user uploads or generated outputs. */
export const hasExistingWorkAtom = atom<boolean>((get) =>
  get(threadsListAtom).some(
    (thread) =>
      Boolean(thread.selfieImage) ||
      Boolean(thread.sceneStillImage) ||
      (thread.sceneImages?.length ?? 0) > 0 ||
      Boolean(thread.castingRun) ||
      Boolean(thread.burstRun) ||
      Boolean(thread.directorRun) ||
      thread.uploadedCharacterSheets.length > 0 ||
      Object.keys(thread.characterVideoSheets).length > 0 ||
      Object.keys(thread.voiceAuditions).length > 0
  )
)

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

function indexAtoms<K, V>(
  keys: readonly K[],
  create: (key: K) => Atom<V>
): ReadonlyMap<K, Atom<V>> {
  return new Map(keys.map((key) => [key, create(key)]))
}

function numberedSlots(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index + 1)
}

const castSlots = numberedSlots(MAX_CAST_SIZE)
const variantItemAtoms = indexAtoms(castSlots, (n) =>
  selectAtom(
    castingRunAtom,
    (run) => run?.variants.find((item) => item.variantNumber === n) ?? null
  )
)
const variantSelectedAtoms = indexAtoms(
  numberedSlots(FACE_VARIANT_COUNT),
  (n) => selectAtom(selectedVariantNumbersAtom, (nums) => nums.includes(n))
)
const sheetStateEntryAtoms = indexAtoms(castSlots, (n) =>
  selectAtom(characterSheetsStateMapAtom, (map) => map[n])
)
const characterVoiceAtoms = indexAtoms(castSlots, (n) =>
  selectAtom(characterVoicesAtom, (voices) => voices[n])
)
const characterVoiceUploadAtoms = indexAtoms(castSlots, (n) =>
  selectAtom(characterVoiceUploadsAtom, (uploads) => uploads[n])
)
const voiceAuditionAtoms = indexAtoms(castSlots, (n) =>
  selectAtom(voiceAuditionsAtom, (auditions) => auditions[n])
)
const videoSheetAtoms = indexAtoms(castSlots, (n) =>
  selectAtom(characterVideoSheetsAtom, (sheets) => sheets[n])
)
const characterPerformanceNotesAtoms = indexAtoms(castSlots, (n) =>
  selectAtom(characterPerformanceNotesAtom, (notes) => notes[n] ?? "")
)
const characterVoiceAccentAtoms = indexAtoms(castSlots, (n) =>
  selectAtom(characterVoiceAccentsAtom, (accents) => accents[n] ?? "")
)
const burstIds = BURST_DEFINITIONS.map(({ burstId }) => burstId)
const burstEnabledAtoms = indexAtoms(burstIds, (burstId) =>
  selectAtom(enabledBurstIdsAtom, (ids) => ids.includes(burstId))
)
const burstItemAtoms = indexAtoms(burstIds, (burstId) =>
  selectAtom(
    burstRunAtom,
    (run) => run?.bursts.find((item) => item.burstId === burstId) ?? null
  )
)
const burstSelectsAtoms = indexAtoms(burstIds, (burstId) =>
  selectAtom(burstRunAtom, (run) => run?.selects?.[burstId] ?? null)
)
const directorItemAtoms = indexAtoms([1, 2] as const, (n) =>
  selectAtom(
    directorRunAtom,
    (run) => run?.videos.find((item) => item.variationNumber === n) ?? null
  )
)

const directorTakeItemAtoms = new Map<
  string,
  Atom<DirectorVideoResultItem | null>
>()
const directorFrameOrderAtoms = new Map<string, Atom<number>>()
const MAX_DYNAMIC_SELECTOR_ATOMS = 256

/** Keeps dynamic selector caches bounded while preserving stable identities for mounted consumers. */
function getOrCreateAtom<K, V>(
  cache: Map<K, Atom<V>>,
  key: K,
  create: () => Atom<V>
): Atom<V> {
  const cached = cache.get(key)
  if (cached) return cached

  if (cache.size >= MAX_DYNAMIC_SELECTOR_ATOMS) {
    const oldest = cache.keys().next()
    if (!oldest.done) cache.delete(oldest.value)
  }
  const entry = create()
  cache.set(key, entry)
  return entry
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

/** Returns a stable atom selecting the Seed Audio 1.5 voice audition for cast slot `variantNumber`. */
export function getVoiceAuditionAtom(
  variantNumber: number
): Atom<CharacterVoiceAudition | undefined> {
  return voiceAuditionAtoms.get(variantNumber) ?? voiceAuditionAtoms.get(1)!
}

/** Returns a stable atom selecting the Step 04 Character Video Sheet for cast slot `variantNumber`. */
export function getVideoSheetAtom(
  variantNumber: number
): Atom<CharacterVideoSheet | undefined> {
  return videoSheetAtoms.get(variantNumber) ?? videoSheetAtoms.get(1)!
}

/** Returns a stable atom selecting the signature-move / performance notes for cast slot `variantNumber`. */
export function getCharacterPerformanceNotesAtom(
  variantNumber: number
): Atom<string> {
  return (
    characterPerformanceNotesAtoms.get(variantNumber) ??
    characterPerformanceNotesAtoms.get(1)!
  )
}

/** Returns a stable atom selecting the voice accent override for cast slot `variantNumber`. */
export function getCharacterVoiceAccentAtom(
  variantNumber: number
): Atom<string> {
  return (
    characterVoiceAccentAtoms.get(variantNumber) ??
    characterVoiceAccentAtoms.get(1)!
  )
}

const extraCharacterAtoms = new Map<string, Atom<ExtraCharacter | null>>()
const extraCharacterBySlotAtoms = new Map<number, Atom<ExtraCharacter | null>>()
const extraCharacterIndexAtoms = new Map<string, Atom<number>>()
const uploadedCharacterSheetBySlotAtoms = new Map<
  number,
  Atom<UploadedCharacterSheet | null>
>()
const wardrobeAnalyzingAtoms = new Map<string, Atom<boolean>>()

/** Returns a stable atom selecting whether wardrobe analysis is running for `key` (`"main"` or an extra character `id`). */
export function getWardrobeAnalyzingAtom(key: string): Atom<boolean> {
  return getOrCreateAtom(wardrobeAnalyzingAtoms, key, () =>
    selectAtom(wardrobeAnalyzingKeysAtom, (keys) => Boolean(keys[key]))
  )
}

/** Returns a stable atom selecting one additional character by `id`. */
export function getExtraCharacterAtom(id: string): Atom<ExtraCharacter | null> {
  return getOrCreateAtom(extraCharacterAtoms, id, () =>
    selectAtom(
      extraCharactersAtom,
      (characters) => characters.find((item) => item.id === id) ?? null
    )
  )
}

/** Returns a stable atom selecting the additional character that holds cast `slot`, if any. */
export function getExtraCharacterBySlotAtom(
  slot: number
): Atom<ExtraCharacter | null> {
  return getOrCreateAtom(extraCharacterBySlotAtoms, slot, () =>
    selectAtom(
      extraCharactersAtom,
      (characters) => characters.find((item) => item.slot === slot) ?? null
    )
  )
}

/** Returns a stable atom selecting the user-uploaded character sheet that holds cast `slot`, if any. */
export function getUploadedCharacterSheetBySlotAtom(
  slot: number
): Atom<UploadedCharacterSheet | null> {
  return getOrCreateAtom(uploadedCharacterSheetBySlotAtoms, slot, () =>
    selectAtom(
      uploadedCharacterSheetsAtom,
      (sheets) => sheets.find((item) => item.slot === slot) ?? null
    )
  )
}

/**
 * Returns a stable atom selecting the 0-based `@Image` position of an
 * additional character within the whole cast (after the main character's
 * selected variants), or `-1` when it no longer exists.
 */
export function getExtraCharacterCastIndexAtom(id: string): Atom<number> {
  return getOrCreateAtom(extraCharacterIndexAtoms, id, () =>
    atom((get) => {
      const slot = get(extraCharactersAtom).find((item) => item.id === id)?.slot
      return slot === undefined ? -1 : get(castVariantNumbersAtom).indexOf(slot)
    })
  )
}

const propSheetAtoms = new Map<string, Atom<PropSheet | null>>()

/** Returns a stable atom selecting a single prop sheet by `id` from `propSheetsAtom`. */
export function getPropSheetAtom(id: string): Atom<PropSheet | null> {
  return getOrCreateAtom(propSheetAtoms, id, () =>
    selectAtom(
      propSheetsAtom,
      (sheets) => sheets.find((sheet) => sheet.id === id) ?? null
    )
  )
}

/** Returns a stable atom selecting whether burst method `burstId` (`A..F`) is enabled. */
export function getBurstEnabledAtom(burstId: BurstId): Atom<boolean> {
  return burstEnabledAtoms.get(burstId) ?? burstEnabledAtoms.get("E")!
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
  return getOrCreateAtom(directorTakeItemAtoms, key, () =>
    selectAtom(
      directorTakesAtom,
      (takes) =>
        takes
          .find((take) => take.id === takeId)
          ?.videos.find((item) => item.variationNumber === variationNumber) ??
        null
    )
  )
}

/**
 * Returns a stable atom selecting the 0-based selection order of the Step 08
 * still at `imageUrl` among the Director's selected stills, or `-1` when unselected.
 */
export function getDirectorFrameOrderAtom(imageUrl: string): Atom<number> {
  return getOrCreateAtom(directorFrameOrderAtoms, imageUrl, () =>
    atom((get) =>
      get(directorFramesAtom).findIndex((frame) => frame.imageUrl === imageUrl)
    )
  )
}

const propIncludedIndexAtoms = new Map<string, Atom<number>>()

/** Narrow cached selector for a prop's 0-based index among included props (or `-1` if excluded). */
export function getPropIncludedIndexAtom(propId: string): Atom<number> {
  return getOrCreateAtom(propIncludedIndexAtoms, propId, () =>
    atom((get) =>
      get(propSheetsAtom)
        .filter((sheet) => sheet.isIncluded)
        .findIndex((sheet) => sheet.id === propId)
    )
  )
}

export interface DirectorTakeLookup {
  take: DirectorTake | undefined
  takeRow: number
}

const directorTakeLookupAtoms = new Map<string, Atom<DirectorTakeLookup>>()

/** Narrow cached selector returning a single director take and its 0-based row index. */
export function getDirectorTakeLookupAtom(
  takeId: string | undefined
): Atom<DirectorTakeLookup> {
  const key = takeId ?? ""
  return getOrCreateAtom(directorTakeLookupAtoms, key, () =>
    selectAtom(
      directorTakesAtom,
      (takes): DirectorTakeLookup => {
        if (!takeId) return { take: undefined, takeRow: -1 }
        const takeRow = takes.findIndex((item) => item.id === takeId)
        return { take: takeRow >= 0 ? takes[takeRow] : undefined, takeRow }
      },
      (a, b) => a.take === b.take && a.takeRow === b.takeRow
    )
  )
}
