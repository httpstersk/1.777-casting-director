/**
 * Extracts a human-readable error message from a non-OK `fetch` Response.
 *
 * @param response - Non-OK HTTP response returned by `fetch`.
 * @param fallbackLabel - Prefix used when no JSON `error` field is present.
 * @returns Human-readable error message string.
 */
export async function readErrorMessageFromResponse(
  response: Response,
  fallbackLabel: string
): Promise<string> {
  try {
    const errorPayload = (await response.json()) as { error?: string }
    if (errorPayload?.error) {
      return errorPayload.error
    }
  } catch {
    // Ignore JSON parse errors on non-JSON error responses.
  }
  return `${fallbackLabel} (${response.status})`
}
