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

/**
 * Executes a `POST` request that returns a newline-delimited JSON (`application/x-ndjson`)
 * event stream, invoking `onEvent` for each parsed line as it arrives.
 *
 * If the stream emits a `{ type: "error", message }` event, this function throws an `Error`
 * with that message.
 *
 * @param url - Endpoint URL or path.
 * @param body - Serializable request body payload.
 * @param fallbackErrorLabel - Fallback label used on non-OK HTTP responses.
 * @param onEvent - Callback invoked synchronously for every non-ping event.
 * @param signal - Optional `AbortSignal` to cancel the in-flight stream.
 */
export async function postNdjsonStream<
  TRequest,
  TEvent extends { message?: string; type: string },
>(
  url: string,
  body: TRequest,
  fallbackErrorLabel: string,
  onEvent: (event: TEvent) => void,
  signal?: AbortSignal
): Promise<void> {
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

  if (!response.body) {
    throw new Error(`${fallbackErrorLabel}: empty response stream.`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  function processLine(rawLine: string) {
    const trimmed = rawLine.trim()
    if (!trimmed) return

    const event = JSON.parse(trimmed) as TEvent
    if (event.type === "ping") return
    if (event.type === "error") {
      throw new Error(event.message || fallbackErrorLabel)
    }
    onEvent(event)
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() ?? ""

      for (const line of lines) {
        processLine(line)
      }
    }

    buffer += decoder.decode()
    if (buffer.trim()) {
      processLine(buffer)
    }
  } catch (error) {
    // `processLine` can throw mid-stream (a `{ type: "error" }` event, or an
    // abort). Cancel the reader so the underlying connection is torn down
    // immediately instead of continuing to download a response no one reads.
    await reader.cancel(error).catch(() => undefined)
    throw error
  } finally {
    reader.releaseLock()
  }
}

/**
 * Executes a typed JSON `PUT` request and throws a descriptive `Error` if the
 * response status is not OK (`2xx`).
 *
 * @param url - Endpoint URL or path.
 * @param body - Serializable request body payload.
 * @param fallbackErrorLabel - Fallback label used when the error body contains no message.
 * @param signal - Optional `AbortSignal`.
 * @returns Parsed JSON response typed as `TResponse`.
 */
export async function putJson<TRequest, TResponse>(
  url: string,
  body: TRequest,
  fallbackErrorLabel: string,
  signal?: AbortSignal
): Promise<TResponse> {
  const response = await fetch(url, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "PUT",
    signal,
  })

  if (!response.ok) {
    throw new Error(
      await readErrorMessageFromResponse(response, fallbackErrorLabel)
    )
  }

  return (await response.json()) as TResponse
}
