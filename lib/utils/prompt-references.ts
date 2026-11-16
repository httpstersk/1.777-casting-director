/**
 * Normalizes a Seedance 2.5 prompt's reference tags. `@Image N` / `@ImageN`
 * indices are clamped so they never exceed the number of attached images.
 * `@Audio` tags are removed: the agent never writes them, and the studio
 * binds each voice itself in a `VOICE REFERENCES` section, so a stray tag
 * could only point at the wrong character's voice (or at a file fal does not have).
 *
 * @param prompt - Raw Seedance 2.5 prompt text.
 * @param availableImages - Total count of bound reference images (`@Image 1..N`).
 * @returns Prompt with clamped `@ImageN` tags and no `@Audio` tags.
 */
export function normalizeSeedanceReferences(
  prompt: string,
  availableImages: number
): string {
  return prompt
    .replace(/@Image\s*(\d+)/gi, (_match, rawIndex: string) => {
      const parsed = Number.parseInt(rawIndex, 10)
      if (!Number.isFinite(parsed) || parsed <= 1) {
        return "@Image1"
      }
      return `@Image${Math.min(parsed, Math.max(1, availableImages))}`
    })
    .replace(/ ?@Audio\s*\d+/gi, "")
}
