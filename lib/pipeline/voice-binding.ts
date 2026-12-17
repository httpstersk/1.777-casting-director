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
}

const VOICE_REFERENCES_HEADING = "VOICE REFERENCES"

/**
 * A prompt section start: a standalone all-caps heading (`LOCATION MAP`,
 * `ASSETS:`) or an inline slot label opening a line (`GEOMETRY MAP: ...`).
 * CRITICAL blocks use an em dash before their text, so they never match.
 */
const SECTION_START = /^[A-Z][A-Z0-9 /&,'()+-]{2,}(:|$)/

/** The references section the voice block follows: `ACTIVE REFERENCES` in older sheets, `ASSETS` in the Shotcaller spine, `IMAGE REFERENCES` in the Muse Video 2 structure. */
const REFERENCES_SECTION = /^(ACTIVE REFERENCES|ASSETS|IMAGE REFERENCES)(:|$)/

/** One prompt line tying a voice file to its character's sheet. */
function buildVoiceLine(voice: VoiceBinding): string {
  const { audioNumber, imageNumber } = voice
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
