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
 * Lowercases `value`, replaces every run of characters outside
 * `[a-z0-9-_]` with a single hyphen, and trims leading/trailing hyphens.
 * Falls back to `fallback` when the result would otherwise be empty.
 *
 * @param value - Raw string to normalize into a filesystem/URL-safe slug.
 * @param fallback - Value returned when `value` sanitizes to an empty string.
 * @returns A sanitized, non-empty slug.
 */
export function slugify(value: string, fallback: string): string {
  const slug = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return slug || fallback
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
