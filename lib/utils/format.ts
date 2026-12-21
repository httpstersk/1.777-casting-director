/**
 * Deterministic negative animation-delay (ms) derived from a tile code
 * (`"01"`, `"A"`, `"V2"`, `"@Image 3"`), so neighbouring tiles ripple across a
 * grid instead of sweeping in mechanical lockstep while starting on frame 0.
 */
export function getCodeShimmerDelayMs(code: string): number {
  const trailingDigits = /(\d+)\s*$/.exec(code)
  if (trailingDigits?.[1]) {
    const index = Math.max(0, Number.parseInt(trailingDigits[1], 10) - 1)
    return (index % 10) * -280
  }
  if (code.length === 1) {
    const alphaIndex = code.toUpperCase().charCodeAt(0) - 65
    if (alphaIndex >= 0 && alphaIndex < 26) {
      return alphaIndex * -360
    }
  }
  const hash = code
    .split("")
    .reduce((value, unit) => (value * 31 + unit.charCodeAt(0)) | 0, 0)
  return (Math.abs(hash) % 8) * -280
}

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

/** Derives a human-readable label from an uploaded image file name. */
export function deriveLabelFromFileName(
  fileName: string,
  maxLength: number
): string {
  const stem = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  return stem.slice(0, maxLength)
}
