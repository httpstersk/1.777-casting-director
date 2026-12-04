import { readErrorMessageFromResponse } from "@/lib/utils"

/**
 * Sends `body` as JSON and throws a descriptive `Error` if the response
 * status is not OK (`2xx`).
 */
async function fetchJson<TRequest>(
  method: "DELETE" | "PATCH" | "POST" | "PUT",
  url: string,
  body: TRequest,
  fallbackErrorLabel: string,
  signal?: AbortSignal
): Promise<Response> {
  const response = await fetch(url, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method,
    signal,
  })

  if (!response.ok) {
    throw new Error(
      await readErrorMessageFromResponse(response, fallbackErrorLabel)
    )
  }

  return response
}

/**
 * Executes a typed JSON `GET` request and throws a descriptive `Error` if the
 * response status is not OK (`2xx`).
 */
export async function getJson<TResponse>(
  url: string,
  fallbackErrorLabel: string,
  signal?: AbortSignal
): Promise<TResponse> {
  const response = await fetch(url, {
    method: "GET",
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
 * Executes a typed JSON `DELETE` request and throws a descriptive `Error` if
 * the response status is not OK (`2xx`).
 */
export async function deleteJson<TRequest, TResponse>(
  url: string,
  body: TRequest,
  fallbackErrorLabel: string,
  signal?: AbortSignal
): Promise<TResponse> {
  const response = await fetchJson(
    "DELETE",
    url,
    body,
    fallbackErrorLabel,
    signal
  )
  return (await response.json()) as TResponse
}

/**
 * Executes a typed JSON `PATCH` request and throws a descriptive `Error` if
 * the response status is not OK (`2xx`).
 */
export async function patchJson<TRequest, TResponse>(
  url: string,
  body: TRequest,
  fallbackErrorLabel: string,
  signal?: AbortSignal
): Promise<TResponse> {
  const response = await fetchJson(
    "PATCH",
    url,
    body,
    fallbackErrorLabel,
    signal
  )
  return (await response.json()) as TResponse
}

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
  const response = await fetchJson(
    "POST",
    url,
    body,
    fallbackErrorLabel,
    signal
  )
  return (await response.json()) as TResponse
}

/**
 * Splits a decoded text stream into complete lines, holding back any trailing
 * partial line until more text arrives (or the stream ends).
 */
function createLineSplitter(): TransformStream<string, string> {
  // A transform instance owns the unfinished line between chunks.
  const pending = { line: "" }

  return new TransformStream({
    transform(chunk, controller) {
      const lines = (pending.line + chunk).split("\n")
      pending.line = lines.at(-1) ?? ""
      for (const line of lines.slice(0, -1)) controller.enqueue(line)
    },
    flush(controller) {
      if (pending.line) controller.enqueue(pending.line)
    },
  })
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
  const response = await fetchJson(
    "POST",
    url,
    body,
    fallbackErrorLabel,
    signal
  )

  if (!response.body) {
    throw new Error(`${fallbackErrorLabel}: empty response stream.`)
  }

  const reader = response.body
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(createLineSplitter())
    .getReader()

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
      processLine(value)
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
  const response = await fetchJson("PUT", url, body, fallbackErrorLabel, signal)
  return (await response.json()) as TResponse
}
