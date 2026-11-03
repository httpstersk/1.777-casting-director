import { readErrorMessageFromResponse } from "@/lib/utils"

/**
 * Executes a typed JSON `POST` request and throws a descriptive `Error` if the
 * response status is not OK (`2xx`).
 *
 * @param url - Endpoint URL or path.
 * @param body - Serializable request body payload.
 * @param fallbackErrorLabel - Fallback label used when the error body contains no message.
 * @param signal - Optional `AbortSignal` forwarded from TanStack Query.
 * @returns Parsed JSON response typed as `TResponse`.
 */
export async function postJson<TRequest, TResponse>(
  url: string,
  body: TRequest,
  fallbackErrorLabel: string,
  signal?: AbortSignal
): Promise<TResponse> {
  const response = await fetch(url, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
    signal,
  })

  if (!response.ok) {
    throw new Error(
      await readErrorMessageFromResponse(response, fallbackErrorLabel)
    )
  }

  return (await response.json()) as TResponse
}
