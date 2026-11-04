/**
 * Returns the message of an `Error`, or `fallback` for any other thrown value.
 *
 * @param error - Unknown value caught from a `try`/`catch` or rejected promise.
 * @param fallback - Message used when `error` is not an `Error` instance.
 * @returns Human-readable error message.
 */
export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/**
 * Returns true when an API error indicates a missing/unknown fal model endpoint.
 *
 * @param error - Unknown error thrown by a provider request.
 * @returns True if the error indicates HTTP 404 or a missing endpoint.
 */
export function isNotFoundEndpointError(error: unknown): boolean {
  return /\bnot found\b|\b404\b/i.test(String(error))
}
