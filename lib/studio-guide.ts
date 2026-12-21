import type { CanvasStepId } from "@/lib/atoms"

/** Local storage key tracking when the user last visited and whether they dismissed the welcome guide. */
export const STUDIO_GUIDE_STORAGE_KEY = "casting-director:studio-guide"

/** Returning after 14 days triggers a quiet "Welcome back" refresher prompt. */
export const STUDIO_LONG_BREAK_MS = 14 * 24 * 60 * 60 * 1000

/** Persisted visit record for deciding when to surface first-time or returning-user guidance. */
export interface StudioGuideRecord {
  dismissedWelcome: boolean
  lastSeenAt: number | null
}

/** Visit classification used to decide between first-time onboarding, a welcome-back nudge, or silence. */
export type StudioVisitKind =
  | "first-time"
  | "regular"
  | "returning-after-break"

/** Opening mode for the Studio Guide modal so its greeting and primary action fit the moment. */
export type StudioGuideMode = "first-time" | "manual" | "returning"

/** Reads the persisted Studio Guide visit record safely across SSR and private browsing modes. */
export function readStudioGuideRecord(): StudioGuideRecord | null {
  try {
    const raw = globalThis.localStorage?.getItem(STUDIO_GUIDE_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return null
    const candidate = parsed as Record<string, unknown>
    return {
      dismissedWelcome: candidate.dismissedWelcome === true,
      lastSeenAt:
        typeof candidate.lastSeenAt === "number" &&
        Number.isFinite(candidate.lastSeenAt)
          ? candidate.lastSeenAt
          : null,
    }
  } catch {
    return null
  }
}

/** Persists the Studio Guide visit record safely; silently no-ops when storage is unavailable. */
export function writeStudioGuideRecord(record: StudioGuideRecord): void {
  try {
    globalThis.localStorage?.setItem(
      STUDIO_GUIDE_STORAGE_KEY,
      JSON.stringify(record)
    )
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

/**
 * Classifies the current visit:
 * - `"first-time"` when no visit record exists and the user has no existing saved work.
 * - `"returning-after-break"` when the user last visited at least {@link STUDIO_LONG_BREAK_MS} ago
 *   (or has existing IndexedDB work after clearing localStorage).
 * - `"regular"` for normal repeat visits.
 */
export function classifyStudioVisit(options: {
  hasExistingWork: boolean
  now?: number
  record: StudioGuideRecord | null
}): StudioVisitKind {
  const { hasExistingWork, now = Date.now(), record } = options
  if (!record || record.lastSeenAt === null) {
    return hasExistingWork ? "returning-after-break" : "first-time"
  }
  if (!record.dismissedWelcome && !hasExistingWork) {
    return "first-time"
  }
  if (now - record.lastSeenAt >= STUDIO_LONG_BREAK_MS) {
    return "returning-after-break"
  }
  return "regular"
}

/** One high-level stage in the 4-part studio workflow overview. */
export interface StudioOverviewStage {
  description: string
  focusStepId: CanvasStepId
  range: string
  title: string
}

/** Four-phase mental model of the 11-step canvas pipeline. */
export const STUDIO_OVERVIEW_STAGES: readonly StudioOverviewStage[] = [
  {
    description:
      "Drop a reference portrait, optionally attach character props (logos, jewelry, signature objects), generate 10 casting looks (or skip casting), build 16:9 image sheets, and optionally design Seed Audio 1.5 voices + 10s video sheets.",
    focusStepId: "reference",
    range: "01–05",
    title: "Cast",
  },
  {
    description:
      "Upload a 16:9 scene still to set lighting and camera look, and optionally block the room in 3D previz.",
    focusStepId: "scene",
    range: "06–07",
    title: "Stage",
  },
  {
    description:
      "Shoot 5-second multi-camera bursts or a 30-second Scene Digest (60 timed cuts), then pin up to 8 extracted stills from the cuts you like best.",
    focusStepId: "bursts",
    range: "08–09",
    title: "Shoot",
  },
  {
    description:
      "Fine-tune the auto-drafted shot list (or write a brief), direct two videos (V1 continuous + V2 multi-shot), and iterate in Director chat.",
    focusStepId: "director",
    range: "10–11",
    title: "Direct",
  },
]

/** Quick practical notes that save first-time and returning users time. */
export const STUDIO_QUICK_NOTES: readonly {
  detail: string
  title: string
}[] = [
  {
    detail:
      "Turn on Skip casting in 01 to go straight from a photo (plus any 02—Props) to a sheet, or click Skip to Sheets to drop your own 16:9 sheets in 04.",
    title: "Two ways to start faster",
  },
  {
    detail:
      "02—Props, 05—Video Sheets, and 07—Previz are optional. Attach character props in 02 to bake them into Casting and Sheets, audition voices & 10s video sheets in 05, or jump straight from 04—Sheets to 06—Scene.",
    title: "Optional prop, voice & staging steps",
  },
  {
    detail:
      "Every thread saves automatically in your browser (⌘B), and media runs keep finishing in the background if you switch threads.",
    title: "Local history & background runs",
  },
]

/** One keyboard shortcut entry shown in the Shortcuts tab of the Studio Guide. */
export interface StudioShortcutEntry {
  action: string
  keys: readonly string[]
}

/** Grouped keyboard shortcut reference matching every global and previz binding in the studio. */
export const STUDIO_SHORTCUT_GROUPS: readonly {
  items: readonly StudioShortcutEntry[]
  title: string
}[] = [
  {
    items: [
      { action: "Focus steps 01 through 11", keys: ["1–9", "0", "⇧1"] },
      { action: "Fit entire 11-step pipeline", keys: ["F"] },
      { action: "Pan canvas", keys: ["Drag", "Scroll"] },
      { action: "Zoom canvas", keys: ["Pinch"] },
      { action: "Toggle dark / light theme", keys: ["D"] },
      { action: "Cycle canvas grid pattern", keys: ["⇧", "P"] },
    ],
    title: "Canvas",
  },
  {
    items: [
      { action: "Toggle Threads sidebar", keys: ["⌘", "B"] },
      { action: "Toggle Director chat", keys: ["⌘", "J"] },
      { action: "Toggle both sidebars", keys: ["⌘", "."] },
      { action: "Open Studio guide", keys: ["?"] },
    ],
    title: "Panels & help",
  },
  {
    items: [
      { action: "Move / Rotate / Scale tool", keys: ["W", "E", "R"] },
      { action: "Toggle World / Object axes", keys: ["X"] },
      { action: "Hold to flip snapping", keys: ["⇧"] },
      { action: "Expand 3D viewport", keys: ["M"] },
      { action: "Undo / Redo blocking", keys: ["⌘", "Z"] },
    ],
    title: "3D Previz (Step 07)",
  },
]
