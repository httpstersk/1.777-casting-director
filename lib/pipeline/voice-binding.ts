/** A voiced character as the prompt refers to it. */
export interface VoiceBinding {
  /** 1-based `@Audio` index in `audio_urls`. */
  audioNumber: number
  /** 1-based `@Image` index of the character's sheet. */
  imageNumber: number
  /** Character name as the sheet is labelled. */
  label: string
}

const VOICE_REFERENCES_HEADING = "VOICE REFERENCES"

/** A prompt section heading: a line of capitals such as `LOCATION MAP`. */
const SECTION_HEADING = /^[A-Z][A-Z0-9 /&,'()-]{2,}$/

/** One prompt line tying a voice file to its character's sheet. */
function buildVoiceLine(voice: VoiceBinding): string {
  const { audioNumber, imageNumber, label } = voice
  return `${label} voice: @Audio${audioNumber} — the speaking voice of ${label}: @Image${imageNumber}. Every line ${label} speaks uses this voice's timbre, pitch, and accent. Do not use its words, background noise, or music.`
}

/** Drops an existing `VOICE REFERENCES` section so the block is never doubled. */
function removeVoiceSection(lines: string[]): string[] {
  const start = lines.findIndex(
    (line) => line.trim() === VOICE_REFERENCES_HEADING
  )
  if (start === -1) return lines
  let end = start + 1
  while (end < lines.length && !SECTION_HEADING.test(lines[end].trim()))
    end += 1
  return [...lines.slice(0, start), ...lines.slice(end)]
}

/**
 * Adds a `VOICE REFERENCES` section that binds every voiced character's audio
 * to their sheet, right after the `ACTIVE REFERENCES` section when the prompt
 * has one and at the end otherwise. Applied by the server on every render, so
 * the binding never depends on what the agent or the user wrote.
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

  const active = lines.findIndex((line) => line.trim() === "ACTIVE REFERENCES")
  if (active === -1) {
    return `${lines.join("\n").trimEnd()}\n\n${block.join("\n").trimEnd()}`
  }

  let next = active + 1
  while (next < lines.length && !SECTION_HEADING.test(lines[next].trim()))
    next += 1
  if (next >= lines.length) {
    return `${lines.join("\n").trimEnd()}\n\n${block.join("\n").trimEnd()}`
  }

  return [...lines.slice(0, next), ...block, ...lines.slice(next)].join("\n")
}
