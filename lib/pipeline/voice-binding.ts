/** A voiced character as the prompt refers to it. */
export interface VoiceBinding {
  /** 1-based `@Audio` index in `audio_urls`. */
  audioNumber: number
  /** 1-based `@Image` index of the character's sheet. */
  imageNumber: number
  /**
   * Character name as the sheet is labelled, used in system prompts and
   * logging. The prompt line itself is tag-only, because prompt bodies never
   * carry character names.
   */
  label: string
  /** Optional requested accent overriding the sample clip's original accent while preserving timbre and pitch. */
  voiceAccent?: string
}

/** A character video sheet as the prompt refers to it. */
export interface VideoSheetBinding {
  /** 1-based `@Image` index of the character's sheet. */
  imageNumber: number
  /** Character display label, used in system prompts and logging. */
  label: string
  /** Optional signature moves / performance notes for system-prompt alignment. */
  signatureNotes?: string
  /** 1-based `@Video` index in `video_urls` / `reference_video_urls`. */
  videoNumber: number
}

const VOICE_REFERENCES_HEADING = "VOICE REFERENCES"
const VIDEO_SHEET_REFERENCES_HEADING = "CHARACTER VIDEO REFERENCES"

/**
 * A prompt section start: a standalone all-caps heading (`LOCATION MAP`,
 * `ASSETS:`) or an inline slot label opening a line (`GEOMETRY MAP: ...`).
 * CRITICAL blocks use an em dash before their text, so they never match.
 */
const SECTION_START = /^[A-Z][A-Z0-9 /&,'()+-]{2,}(:|$)/

/** The references section the voice block follows: `ACTIVE REFERENCES` in older sheets, `ASSETS` in the Seedance scene-director spine, `IMAGE REFERENCES` in the Muse scene-director structure. */
const REFERENCES_SECTION = /^(ACTIVE REFERENCES|ASSETS|IMAGE REFERENCES)(:|$)/

/** One prompt line tying a voice file to its character's sheet. */
function buildVoiceLine(voice: VoiceBinding): string {
  const { audioNumber, imageNumber, voiceAccent } = voice
  const accent = voiceAccent?.trim()
  if (accent) {
    return `@Audio${audioNumber} — the speaking voice of @Image${imageNumber}. Every line @Image${imageNumber} speaks uses this voice's vocal timbre and pitch, spoken with a natural ${accent} accent (overriding the sample's original accent). Do not use its words, background noise, or music.`
  }
  return `@Audio${audioNumber} — the speaking voice of @Image${imageNumber}. Every line @Image${imageNumber} speaks uses this voice's timbre, pitch, and accent. Do not use its words, background noise, or music.`
}

function nextSectionIndex(lines: readonly string[], after: number): number {
  const next = lines.findIndex(
    (line, index) => index > after && SECTION_START.test(line.trim())
  )
  return next === -1 ? lines.length : next
}

/** Drops an existing `VOICE REFERENCES` section so the block is never doubled. */
function removeVoiceSection(lines: string[]): string[] {
  const start = lines.findIndex(
    (line) => line.trim() === VOICE_REFERENCES_HEADING
  )
  if (start === -1) return lines
  const end = nextSectionIndex(lines, start)
  return [...lines.slice(0, start), ...lines.slice(end)]
}

/**
 * Adds a `VOICE REFERENCES` section that binds every voiced character's audio
 * to their sheet, right after the references section (`ACTIVE REFERENCES` or
 * `ASSETS`) when the prompt has one and at the end otherwise. Applied by the
 * server on every render, so the binding never depends on what the agent or
 * the user wrote.
 *
 * @param prompt - Seedance prompt as authored.
 * @param voices - Voiced characters in `@Audio` order.
 * @returns The prompt with the voice section, unchanged when there are no voices.
 */
export function applyVoiceBindings(
  prompt: string,
  voices: readonly VoiceBinding[]
): string {
  if (voices.length === 0) return prompt

  const block = [VOICE_REFERENCES_HEADING, ...voices.map(buildVoiceLine), ""]
  const lines = removeVoiceSection(prompt.split("\n"))

  const anchor = lines.findIndex((line) =>
    REFERENCES_SECTION.test(line.trim())
  )
  const next = anchor === -1 ? lines.length : nextSectionIndex(lines, anchor)
  if (next >= lines.length) {
    return `${lines.join("\n").trimEnd()}\n\n${block.join("\n").trimEnd()}`
  }

  return [...lines.slice(0, next), ...block, ...lines.slice(next)].join("\n")
}

/** One prompt line tying a character video sheet to its character's image sheet. */
function buildVideoSheetLine(sheet: VideoSheetBinding): string {
  const { imageNumber, videoNumber } = sheet
  return `@Video${videoNumber} — character video sheet for @Image${imageNumber}. Use @Video${videoNumber} for @Image${imageNumber}'s speaking voice, facial expressions, movement cadence, and signature moves. Ignore @Video${videoNumber}'s split-screen layout, dark studio backdrop, studio lighting, and turnaround staging.`
}

/** Drops an existing `CHARACTER VIDEO REFERENCES` section so the block is never doubled. */
function removeVideoSheetSection(lines: string[]): string[] {
  const start = lines.findIndex(
    (line) => line.trim() === VIDEO_SHEET_REFERENCES_HEADING
  )
  if (start === -1) return lines
  const end = nextSectionIndex(lines, start)
  return [...lines.slice(0, start), ...lines.slice(end)]
}

/**
 * Adds a `CHARACTER VIDEO REFERENCES` section binding every character's video
 * sheet (`@Video1..N`) to their image sheet (`@Image1..N`), right after
 * `VOICE REFERENCES` (when present) or the references section (`ASSETS` /
 * `IMAGE REFERENCES` / `ACTIVE REFERENCES`). Idempotent across repeated calls.
 */
export function applyVideoSheetBindings(
  prompt: string,
  videoSheets: readonly VideoSheetBinding[]
): string {
  if (videoSheets.length === 0) return prompt

  const block = [
    VIDEO_SHEET_REFERENCES_HEADING,
    ...videoSheets.map(buildVideoSheetLine),
    "",
  ]
  const lines = removeVideoSheetSection(prompt.split("\n"))

  const voiceAnchor = lines.findIndex(
    (line) => line.trim() === VOICE_REFERENCES_HEADING
  )
  const refAnchor = lines.findIndex((line) =>
    REFERENCES_SECTION.test(line.trim())
  )
  const anchor = voiceAnchor !== -1 ? voiceAnchor : refAnchor
  const next = anchor === -1 ? lines.length : nextSectionIndex(lines, anchor)
  if (next >= lines.length) {
    return `${lines.join("\n").trimEnd()}\n\n${block.join("\n").trimEnd()}`
  }

  return [...lines.slice(0, next), ...block, ...lines.slice(next)].join("\n")
}
