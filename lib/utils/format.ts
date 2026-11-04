/**
 * Left-pads a positive integer to two digits (`7` -> `"07"`).
 *
 * @param value - Integer to format.
 * @returns Zero-padded string of at least two characters.
 */
export function padTwoDigits(value: number): string {
  return String(value).padStart(2, "0")
}

/**
 * Collapses whitespace and truncates `text` to `maxLength` characters,
 * appending an ellipsis when the text was shortened.
 *
 * @param text - Raw text to shorten.
 * @param maxLength - Maximum length of the returned string, including the ellipsis.
 * @returns The cleaned and possibly truncated text.
 */
export function truncateText(text: string, maxLength: number): string {
  const cleaned = text.replace(/\s+/g, " ").trim()
  if (cleaned.length <= maxLength) return cleaned
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`
}
