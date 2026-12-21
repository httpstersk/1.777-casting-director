import {
  SCENE_DIGEST_BURST_DEFINITION,
  SCENE_DIGEST_BURST_DURATION_SECONDS,
  SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH,
  SCENE_DIGEST_MAX_REFERENCE_IMAGES,
  SCENE_DIGEST_SHOT_DURATION_SECONDS,
} from "./constants"
import type { BurstVideoInputItem } from "./types"

/** Single timecoded 0.5-second hard-cut shot planned for Burst G (30s Scene Digest). */
export interface SceneDigestShot {
  /** Focal length with FOV, camera angle/elevation, shot size, and locked-off rig. */
  camera: string
  /** Concrete visible story beat naming `@ImageN` subjects, location, and observable detail. */
  visual: string
}

/** Unified time-of-day bucket auto-detected from screenplay sluglines. */
export type SceneTimeOfDay = "day" | "night" | "twilight"

/** Default live-action visual style guidance used when no project style or camera look line is present. */
export const DEFAULT_SCENE_DIGEST_VISUAL_STYLE =
  "Grounded live-action feature cinematography shot on 35mm cinema lenses with physically motivated lighting, natural human skin texture (visible pores, fine hairs, subtle subsurface scattering), realistic garment weight, soft highlight roll-off, fine organic film grain, restrained sharpness, and realistic aerial perspective. Never plastic skin, CGI gloss, or green facial wireframe overlays."

/** Role category of one reference image bound inside `CAST & DESIGN LOCK`. */
export type SceneDigestReferenceKind = "character" | "prop" | "scene"

/** Single resolved reference image binding (`@Image1..@Image8`) for Burst G. */
export interface SceneDigestReferenceBinding {
  /** Role-aware binding sentence beginning with `@ImageN shows ...`. */
  bindingText: string
  /** Data URI or allowlisted remote URL for the video endpoint payload. */
  dataUri: string
  /** 1-based `@Image` index (`1`..`8`). */
  imageIndex: number
  /** Asset role category. */
  kind: SceneDigestReferenceKind
  /** Human-readable label (character name, prop name, or scene/moodboard descriptor). */
  label: string
}

/** Input references for {@link selectSceneDigestReferences}. */
export interface SelectSceneDigestReferencesOptions {
  /** Resolved character sheets (`@Image1..` priority). */
  characterSheets: readonly { dataUri: string; label: string }[]
  /** Optional cap override (defaults to {@link SCENE_DIGEST_MAX_REFERENCE_IMAGES} = 8). */
  maxImages?: number
  /** Resolved prop sheets. */
  propSheets?: readonly { dataUri: string; label: string }[]
  /** Resolved scene still or moodboard references (0 to 6). */
  sceneImages?: readonly { dataUri: string; role?: string }[]
}

/** Ordered reference set and prompt bindings produced by {@link selectSceneDigestReferences}. */
export interface SelectedSceneDigestReferences {
  /** Ordered role-aware `@Image1..@ImageN` bindings (at most 8). */
  bindings: SceneDigestReferenceBinding[]
  /** 1-based `@Image` indices corresponding to character sheets. */
  characterImageIndices: number[]
  /** Ordered image data URIs/URLs in exact `@Image1..@ImageN` order for the video model. */
  orderedReferenceImages: string[]
  /** 1-based `@Image` index of the primary scene still when present, otherwise `1`. */
  startImageIndex: number
}

/** Options for {@link buildSceneDigestPrompt}. */
export interface BuildSceneDigestPromptOptions {
  /** Optional Camera Report "Shot on ..." look line (used when no moodboard style blend is set). */
  cameraLookLine?: string
  /** Optional user look note for `DIRECTOR NOTES:` (capped at 600 chars). */
  directorNotes?: string
  /** Target burst clip duration in seconds (defaults to 30). */
  durationSeconds?: number
  /** Ordered role-aware `@Image1..@Image8` reference bindings. */
  referenceBindings?: readonly Pick<SceneDigestReferenceBinding, "bindingText">[]
  /** Full verbatim screenplay / scene text placed in `FULL SCENE TO SUMMARIZE VISUALLY:` when `shots` is omitted. */
  sceneText?: string
  /** Optional 60 ordered 0.5-second hard-cut shots rendered as an explicit `TIMED SHOTS:` schedule. */
  shots?: readonly SceneDigestShot[]
  /** Optional blended moodboard visual style brief (takes priority over `cameraLookLine`). */
  visualStyle?: string
}

const SLUGLINE_PREFIX_PATTERN =
  /^(?:(?:INT\.?\s*\/\s*EXT\.?|EXT\.?\s*\/\s*INT\.?|I\s*\/\s*E\.?|INT\.|EXT\.)(?:\s|$)|(?:INT|EXT)\s+(?=[A-Z0-9]))/

const LEADING_SCENE_NUMBER_PATTERN =
  /^(?:(?:SCENE|SC\.?)\s*\d+[A-Z]?\s*[:.\-–—]?\s*|\d+[A-Z]?\s*[.:)]?\s+)/i

const TRAILING_SCENE_NUMBER_PATTERN = /\s+\d+[A-Z]?$/

const CONTINUITY_TOKEN_PATTERN =
  /^(?:CONTINUOUS|CONT\.?|CONT'D|LATER|MOMENTS LATER|SECONDS LATER|MINUTES LATER|SHORTLY LATER|SHORTLY AFTER|IMMEDIATELY AFTER|SAME|SAME TIME)$/i

const NIGHT_TOKEN_PATTERN =
  /\b(?:MIDNIGHT|LATE\s+NIGHT|NIGHT|PRE-?DAWN|WEE\s+HOURS|DEAD\s+OF\s+NIGHT)\b/i

const TWILIGHT_TOKEN_PATTERN =
  /\b(?:TWILIGHT|DAWN|DUSK|SUNSET|SUNRISE|MAGIC\s+HOUR|GOLDEN\s+HOUR|BLUE\s+HOUR|EARLY\s+EVENING|LATE\s+EVENING|EVENING)\b/i

const DAY_TOKEN_PATTERN =
  /\b(?:DAYTIME|DAYLIGHT|DAY|EARLY\s+MORNING|LATE\s+MORNING|MORNING|NOON|MIDDAY|LATE\s+AFTERNOON|AFTERNOON)\b/i

function classifyTimeToken(segment: string): SceneTimeOfDay | "continuity" | null {
  const cleaned = segment
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^\w\s'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  if (!cleaned) return null
  if (CONTINUITY_TOKEN_PATTERN.test(cleaned)) return "continuity"
  if (NIGHT_TOKEN_PATTERN.test(cleaned)) return "night"
  if (TWILIGHT_TOKEN_PATTERN.test(cleaned)) return "twilight"
  if (DAY_TOKEN_PATTERN.test(cleaned)) return "day"
  return null
}

/**
 * Inspects screenplay sluglines (`INT.`, `EXT.`, `INT./EXT.`, `I/E.`) in
 * `sceneText` and returns the shared time-of-day bucket (`"night"`, `"day"`, or
 * `"twilight"`) ONLY when at least one slugline resolves to a time of day and
 * every resolved slugline agrees. Returns `null` for mixed times or prose
 * without sluglines.
 */
export function detectSceneTimeOfDay(sceneText: string): SceneTimeOfDay | null {
  if (!sceneText.trim()) return null

  const resolvedBuckets = new Set<SceneTimeOfDay>()
  let lastBucket: SceneTimeOfDay | null = null

  for (const rawLine of sceneText.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue

    const withoutLeadingNumber = trimmed
      .replace(LEADING_SCENE_NUMBER_PATTERN, "")
      .trim()
    const normalizedHeading = withoutLeadingNumber
      .replace(TRAILING_SCENE_NUMBER_PATTERN, "")
      .trim()

    if (!SLUGLINE_PREFIX_PATTERN.test(normalizedHeading)) continue

    const segments = normalizedHeading.split(/\s*[-–—]+\s*/)
    // Check trailing dash-separated segments right-to-left so headings like
    // `INT. CAR - HIGHWAY - NIGHT - CONTINUOUS` resolve to `night`.
    let lineBucket: SceneTimeOfDay | "continuity" | null = null
    for (let i = segments.length - 1; i >= 1; i -= 1) {
      const classified = classifyTimeToken(segments[i] ?? "")
      if (classified === "continuity") {
        if (lineBucket === null) lineBucket = "continuity"
        continue
      }
      if (classified !== null) {
        lineBucket = classified
        break
      }
    }

    // Fallback: handle sluglines without dashes (e.g. `EXT. ROOFTOP NIGHT`).
    if (lineBucket === null && segments.length === 1) {
      const tailWords = normalizedHeading.split(/\s+/).slice(-2).join(" ")
      lineBucket = classifyTimeToken(tailWords)
    }

    if (lineBucket === "continuity") {
      if (lastBucket) {
        resolvedBuckets.add(lastBucket)
      }
    } else if (lineBucket !== null) {
      resolvedBuckets.add(lineBucket)
      lastBucket = lineBucket
    }
  }

  if (resolvedBuckets.size !== 1) return null
  return resolvedBuckets.values().next().value ?? null
}

/**
 * Builds the `TIME OF DAY & LIGHTING LOCK:` paragraph for a unified
 * screenplay time-of-day bucket.
 */
export function buildTimeOfDayLightingLock(timeOfDay: SceneTimeOfDay): string {
  switch (timeOfDay) {
    case "night":
      return "TIME OF DAY & LIGHTING LOCK: NIGHT throughout every single cut — dark night exteriors and night-lit interiors motivated solely by practical lamps, streetlights, signage, vehicle headlights, and cool moonlight/night-sky ambient; deep rich shadows and natural contrast, never bright daylight or sunlit skies."
    case "day":
      return "TIME OF DAY & LIGHTING LOCK: DAY throughout every single cut — consistent natural daylight motivated by sun or overcast sky across all exteriors and window-lit interiors, with coherent shadow direction, color temperature, and exposure across every location."
    case "twilight":
      return "TIME OF DAY & LIGHTING LOCK: TWILIGHT (dawn/dusk) throughout every single cut — low-angle horizon glow and cool blue-hour sky ambient balanced against warm emerging practical lamps, headlights, and interior lights across every exterior and interior cut."
  }
}

/**
 * Builds the exact rapid-fire visual Scene Digest `EDITING RULE` for a burst
 * of `durationSeconds` seconds (default 30s -> 60 explicit 0.5-second hard cuts
 * with violent scale/angle/lens contrast between adjacent shots).
 */
export function buildSceneDigestEditingRule(
  durationSeconds: number = SCENE_DIGEST_BURST_DURATION_SECONDS
): string {
  const shotCount = Math.round(
    durationSeconds / SCENE_DIGEST_SHOT_DURATION_SECONDS
  )
  return `EDITING RULE: ${shotCount} distinct full-frame shots in ${durationSeconds} seconds — ONE RAZOR-SHARP HARD CUT EVERY 0.5 SECONDS at every exact timestamp below. Never hold any shot longer than 0.5 seconds and never merge adjacent shots. Slam instantaneously between wildly contrasting scales, angles, focal lengths, and locations (vast extreme-wide architectural masters crashing straight into tight macro inserts and intense extreme close-ups, floor-scraping low angles snapping to steep overheads, exterior-to-interior thresholds, jagged OTS reverses, vehicles, and foreground-occluded peeks). Apply the visual style and color palette above across every location and shot scale without lingering on slow framing. Locked-off camera per shot, crisp focus, zero motion blur. Instant 1-frame full-frame hard cuts ONLY — NO dissolves, NO crossfades, NO whip-pan blur transitions, NO morphs, NO split screens, NO text overlays, NO title cards, NO captions.`
}

function sanitizeShotLine(text: string): string {
  return text.replace(/\s+/g, " ").trim().replace(/\.+$/, "")
}

/**
 * Formats an ordered list of {@link SceneDigestShot} entries into an explicit
 * Muse-Video-2- and Seedance-compatible `TIMED SHOTS:` schedule with exact
 * 0.5-second timecodes and `X.Xs HARD CUT` markers between every shot.
 */
export function formatSceneDigestTimedShots(
  shots: readonly SceneDigestShot[],
  durationSeconds: number = SCENE_DIGEST_BURST_DURATION_SECONDS
): string {
  const count = shots.length
  const step = count > 0 ? durationSeconds / count : SCENE_DIGEST_SHOT_DURATION_SECONDS
  const stepLabel = Number(step.toFixed(1))
  const header = `TIMED SHOTS: ${count} shots, ${durationSeconds} seconds in total. Hard cuts every ${stepLabel} seconds at the exact timestamps below, no transitions, no dissolves, no holds longer than ${stepLabel} seconds. All shots real-time, locked-off camera per shot.`

  const lines: string[] = [header, ""]
  shots.forEach((shot, index) => {
    const start = (index * step).toFixed(1)
    const end =
      index === count - 1
        ? durationSeconds.toFixed(1)
        : ((index + 1) * step).toFixed(1)
    const camera = sanitizeShotLine(shot.camera)
    const visual = sanitizeShotLine(shot.visual)
    lines.push(`SHOT ${index + 1}, ${start}–${end}s. ${camera}. ${visual}.`)
    if (index < count - 1) {
      lines.push(`${end}s HARD CUT`)
    }
  })
  return lines.join("\n")
}

/**
 * Selects and orders up to 8 role-aware reference images (`@Image1..@Image8`)
 * for Burst G (Scene Digest):
 * 1. Characters first (`@Image1..`)
 * 2. Scene still / moodboard references next
 * 3. Prop sheets last
 *
 * When total references exceed `maxImages` (default 8), reserves 1 slot for
 * the primary scene reference when present so location/grade lock is preserved
 * alongside the cast.
 */
export function selectSceneDigestReferences(
  options: SelectSceneDigestReferencesOptions
): SelectedSceneDigestReferences {
  const {
    characterSheets,
    maxImages = SCENE_DIGEST_MAX_REFERENCE_IMAGES,
    propSheets = [],
    sceneImages = [],
  } = options

  const cap = Math.max(0, maxImages)
  const reservePrimaryScene = sceneImages.length > 0 && cap > 0 ? 1 : 0
  const maxCharacters = Math.max(0, cap - reservePrimaryScene)
  const selectedCharacters = characterSheets.slice(0, maxCharacters)

  const remainingAfterChars = Math.max(0, cap - selectedCharacters.length)
  const selectedScenes = sceneImages.slice(0, remainingAfterChars)

  const remainingAfterScenes = Math.max(
    0,
    remainingAfterChars - selectedScenes.length
  )
  const selectedProps = propSheets.slice(0, remainingAfterScenes)

  const bindings: SceneDigestReferenceBinding[] = []
  const characterImageIndices: number[] = []
  let startImageIndex = 1
  let nextIndex = 1

  for (const character of selectedCharacters) {
    const imageIndex = nextIndex++
    characterImageIndices.push(imageIndex)
    bindings.push({
      bindingText: `@Image${imageIndex} shows character ${character.label} (preserve exact face, hair, age, and wardrobe; ignore the sheet's studio backdrop, triptych layout, and any green facial wireframe guide)`,
      dataUri: character.dataUri,
      imageIndex,
      kind: "character",
      label: character.label,
    })
  }

  const isMoodBoard = selectedScenes.length > 1
  for (let i = 0; i < selectedScenes.length; i += 1) {
    const scene = selectedScenes[i]!
    const imageIndex = nextIndex++
    if (i === 0) {
      startImageIndex = imageIndex
    }
    const roleLabel = scene.role?.trim()
    const bindingText = isMoodBoard
      ? `@Image${imageIndex} shows moodboard reference ${i + 1}${roleLabel ? ` (${roleLabel})` : ""} (preserve architectural motifs, textures, lighting mood, and color grade)`
      : `@Image${imageIndex} shows location and moodboard reference (preserve architectural sightlines, materials, lighting, and color grade)`
    bindings.push({
      bindingText,
      dataUri: scene.dataUri,
      imageIndex,
      kind: "scene",
      label: isMoodBoard ? `Moodboard ${i + 1}` : "Scene reference",
    })
  }

  for (const prop of selectedProps) {
    const imageIndex = nextIndex++
    bindings.push({
      bindingText: `@Image${imageIndex} shows prop ${prop.label} (preserve exact design, materials, color, and real-world scale)`,
      dataUri: prop.dataUri,
      imageIndex,
      kind: "prop",
      label: prop.label,
    })
  }

  return {
    bindings,
    characterImageIndices,
    orderedReferenceImages: bindings.map((binding) => binding.dataUri),
    startImageIndex,
  }
}

/**
 * Assembles the 30-second Burst G (Scene Digest) video prompt:
 *
 * 1. `VISUAL STYLE & FINISH:`
 * 2. `TIME OF DAY & LIGHTING LOCK:` (auto-injected when all sluglines share night/day/twilight)
 * 3. `EDITING RULE:`
 * 4. `CAST & DESIGN LOCK:` (only when >= 1 reference image is bound, up to 8)
 * 5. `DIRECTOR NOTES:` (optional user look note, up to 600 chars)
 * 6. When `shots` are provided: explicit 60-shot `TIMED SHOTS:` schedule with
 *    exact `0.5s HARD CUT` boundaries + `SOUND + CONSTRAINTS:` lock;
 *    otherwise: `FULL SCENE TO SUMMARIZE VISUALLY:` (verbatim screenplay text).
 */
export function buildSceneDigestPrompt(
  options: BuildSceneDigestPromptOptions
): string {
  const {
    cameraLookLine,
    directorNotes,
    durationSeconds = SCENE_DIGEST_BURST_DURATION_SECONDS,
    referenceBindings = [],
    sceneText = "",
    shots,
    visualStyle,
  } = options

  const resolvedVisualStyle =
    visualStyle?.trim() ||
    cameraLookLine?.trim() ||
    DEFAULT_SCENE_DIGEST_VISUAL_STYLE

  const trimmedSceneText = sceneText.trim()
  const detectedTimeOfDay = detectSceneTimeOfDay(trimmedSceneText)
  const trimmedDirectorNotes = directorNotes
    ?.trim()
    .slice(0, SCENE_DIGEST_DIRECTOR_NOTES_MAX_LENGTH)
    .trim()

  const sections: string[] = [
    `VISUAL STYLE & FINISH: ${resolvedVisualStyle}`,
  ]

  if (detectedTimeOfDay) {
    sections.push(buildTimeOfDayLightingLock(detectedTimeOfDay))
  }

  sections.push(buildSceneDigestEditingRule(durationSeconds))

  if (referenceBindings.length > 0) {
    const bindingList = referenceBindings
      .map((binding) => binding.bindingText)
      .join("; ")
    sections.push(
      `CAST & DESIGN LOCK:\n${bindingList}. Preserve exact actor faces, hair, wardrobe, vehicles, moodboard grade, and exterior/interior architectural sightlines consistently across every single cut.`
    )
  }

  if (trimmedDirectorNotes) {
    sections.push(`DIRECTOR NOTES: ${trimmedDirectorNotes}`)
  }

  if (shots && shots.length > 0) {
    sections.push(formatSceneDigestTimedShots(shots, durationSeconds))
    sections.push(
      "SOUND + CONSTRAINTS: No music, no dialogue, no spoken words, no subtitles, no captions, no readable on-screen text, no watermarks. Real human skin with pores, fine hairs, and natural subsurface scattering; never plastic; no green wireframe lines. Locked color palette, exact character faces and wardrobe, and crisp locked-off focus across every 0.5-second hard cut."
    )
  } else {
    const sceneBody =
      trimmedSceneText ||
      "Establish the world and cast from the attached references across exterior-to-interior thresholds, wide architectural masters, medium two-shots, close-ups, OTS reverses, and recurring prop inserts."

    sections.push(`FULL SCENE TO SUMMARIZE VISUALLY:\n${sceneBody}`)
  }

  return sections.join("\n\n")
}

/**
 * Builds the canonical {@link BurstVideoInputItem} for Burst G (30s Scene Digest)
 * deterministically without invoking the LLM Burst Shooting Director agent.
 */
export function buildSceneDigestBurstSpec(
  options: BuildSceneDigestPromptOptions
): BurstVideoInputItem {
  return {
    burstId: SCENE_DIGEST_BURST_DEFINITION.burstId,
    grammar: SCENE_DIGEST_BURST_DEFINITION.grammar,
    prompt: buildSceneDigestPrompt(options),
    title: `Burst ${SCENE_DIGEST_BURST_DEFINITION.burstId} — ${SCENE_DIGEST_BURST_DEFINITION.title}`,
  }
}
