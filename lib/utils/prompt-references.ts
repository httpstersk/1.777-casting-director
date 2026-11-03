/**
 * Returns true when an API error indicates a missing/unknown fal model endpoint.
 *
 * @param error - Unknown error thrown by a provider request.
 * @returns True if the error indicates HTTP 404 or a missing endpoint.
 */
export function isNotFoundEndpointError(error: unknown): boolean {
  return /\bnot found\b|\b404\b/i.test(String(error))
}

/**
 * Normalizes `@Image N` / `@ImageN` tags in a Seedance 2.5 prompt so that
 * indices never exceed the number of attached reference images.
 *
 * @param prompt - Raw Seedance 2.5 prompt text.
 * @param availableImages - Total count of bound reference images (`@Image 1..N`).
 * @returns Prompt with clamped `@ImageN` tags.
 */
export function normalizeSeedanceImageReferences(
  prompt: string,
  availableImages: number
): string {
  return prompt.replace(/@Image\s*(\d+)/gi, (_match, rawIndex: string) => {
    const parsed = Number.parseInt(rawIndex, 10)
    if (!Number.isFinite(parsed) || parsed <= 1) {
      return "@Image1"
    }
    const clamped = Math.min(parsed, Math.max(1, availableImages))
    return `@Image${clamped}`
  })
}
