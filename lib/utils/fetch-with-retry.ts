/** Base delay for the exponential backoff, doubled per failed attempt. */
const BASE_DELAY_MS = 500

/** Upper bound for a single backoff delay before jitter is applied. */
const MAX_DELAY_MS = 8_000

/** How long the client waits for the browser `online` event before giving up. */
const MAX_OFFLINE_WAIT_MS = 120_000

/** HTTP statuses worth retrying: transient timeouts, rate limits, and upstream failures. */
const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([
  408, 425, 429, 500, 502, 503, 504,
])

/** Socket-level error codes undici attaches to `TypeError: fetch failed` causes. */
const NETWORK_ERROR_CODES: ReadonlySet<string> = new Set([
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EPIPE",
  "ETIMEDOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_SOCKET",
])

/** Bun reports the same failures as plain `Error`s with its own code names. */
const BUN_NETWORK_ERROR_CODES: ReadonlySet<string> = new Set([
  "ConnectionClosed",
  "ConnectionRefused",
  "ConnectionReset",
  "TimeoutError",
])

/** Options for {@link fetchWithRetry}. */
export interface FetchWithRetryOptions {
  /**
   * Total fetch attempts including the first. Defaults to `3`. Pass `2` for
   * non-idempotent submits so they are retried at most once.
   */
  maxAttempts?: number
  /**
   * Whether retryable HTTP statuses (408/425/429/5xx) trigger a retry.
   * Defaults to `true`. Pass `false` for non-idempotent requests where the
   * server may have accepted the work despite the error response.
   */
  retryStatuses?: boolean
}

/**
 * Returns true when `error` is a transient connectivity failure thrown by
 * `fetch` (browser `TypeError: Failed to fetch`, undici `fetch failed` with a
 * socket cause), and false for aborts and application-level errors.
 *
 * @param error - Unknown value rejected by `fetch`.
 * @returns True if retrying the request could succeed.
 */
export function isNetworkError(error: unknown): boolean {
  if (
    typeof DOMException !== "undefined" &&
    error instanceof DOMException &&
    error.name === "AbortError"
  ) {
    return false
  }
  if (error instanceof TypeError) {
    return true
  }
  const ownCode = (error as { code?: unknown } | null)?.code
  if (typeof ownCode === "string" && BUN_NETWORK_ERROR_CODES.has(ownCode)) {
    return true
  }
  const causeCode = (error as { cause?: { code?: unknown } } | null)?.cause
    ?.code
  return typeof causeCode === "string" && NETWORK_ERROR_CODES.has(causeCode)
}

/**
 * Returns true when `status` marks a transient server-side failure
 * (408, 425, 429, 500, 502, 503, 504) worth retrying with backoff.
 *
 * @param status - HTTP response status code.
 * @returns True if the request may succeed when retried.
 */
export function isRetryableStatus(status: number): boolean {
  return RETRYABLE_STATUSES.has(status)
}

/** Throws the abort reason when `signal` has already aborted. */
function throwIfAborted(signal: AbortSignal | null | undefined): void {
  if (signal?.aborted) {
    throw signal.reason ?? new DOMException("Aborted", "AbortError")
  }
}

/**
 * Resolves after `ms`, or rejects with the abort reason as soon as `signal`
 * aborts, so a retry wait never outlives a user cancellation.
 */
function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason)
      return
    }

    function onAbort() {
      clearTimeout(timer)
      reject(signal?.reason)
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

/** True only in a browser that currently reports itself offline. */
function isOffline(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    typeof navigator.onLine === "boolean" &&
    !navigator.onLine
  )
}

/**
 * Waits for the browser `online` event, rejecting with `offlineError` after
 * {@link MAX_OFFLINE_WAIT_MS} or with the abort reason when `signal` fires.
 *
 * @param signal - Optional abort signal from the underlying request.
 * @param offlineError - Original network error, rethrown on timeout so the
 *   caller surfaces the real failure rather than a generic wait error.
 */
function waitForOnline(
  signal: AbortSignal | null | undefined,
  offlineError: unknown
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason)
      return
    }

    function cleanup() {
      clearTimeout(timer)
      window.removeEventListener("online", onOnline)
      signal?.removeEventListener("abort", onAbort)
    }

    function onOnline() {
      cleanup()
      resolve()
    }

    function onAbort() {
      cleanup()
      reject(signal?.reason)
    }

    const timer = setTimeout(() => {
      cleanup()
      reject(offlineError)
    }, MAX_OFFLINE_WAIT_MS)

    window.addEventListener("online", onOnline)
    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

/**
 * Parses a `Retry-After` header value (delta-seconds or HTTP-date) into a
 * millisecond delay, or `undefined` when absent or malformed.
 */
function parseRetryAfterMs(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined

  const seconds = Number(headerValue)
  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1000)
  }

  const date = Date.parse(headerValue)
  if (Number.isNaN(date)) return undefined
  return Math.max(0, date - Date.now())
}

/**
 * Computes the delay before attempt `failureCount` (1-based): exponential
 * backoff from {@link BASE_DELAY_MS} capped at {@link MAX_DELAY_MS} with full
 * jitter, raised to `retryAfterMs` when the server asked for a longer wait.
 */
function computeDelayMs(
  failureCount: number,
  retryAfterMs: number | undefined
): number {
  const backoff = Math.min(
    MAX_DELAY_MS,
    BASE_DELAY_MS * 2 ** (failureCount - 1)
  )
  const jittered = Math.random() * backoff
  return Math.max(jittered, retryAfterMs ?? 0)
}

/**
 * `fetch` with connectivity-aware retries: transient network errors and
 * retryable HTTP statuses are re-attempted with exponential backoff and full
 * jitter, honoring `Retry-After` headers and abort signals.
 *
 * When the browser reports itself offline, the next attempt waits for the
 * `online` event (up to two minutes) instead of consuming retry budget.
 * Aborts, non-retryable 4xx statuses, and non-network errors propagate
 * immediately.
 *
 * @param input - `fetch` input (string, `URL`, or `Request`).
 * @param init - `fetch` init; its `signal` aborts retries and waits.
 * @param options - Attempt cap and status-retry toggle, see {@link FetchWithRetryOptions}.
 * @returns The first OK or non-retryable response, or the last retryable
 *   response once attempts are exhausted.
 * @throws The final network error when attempts are exhausted, or the abort
 *   reason when `signal` aborts mid-wait.
 */
export async function fetchWithRetry(
  input: Parameters<typeof fetch>[0],
  init?: Parameters<typeof fetch>[1],
  options?: FetchWithRetryOptions
): Promise<Response> {
  const maxAttempts = Math.max(1, options?.maxAttempts ?? 3)
  const retryStatuses = options?.retryStatuses ?? true
  const signal =
    init?.signal ?? (input instanceof Request ? input.signal : null)

  let failures = 0

  for (;;) {
    throwIfAborted(signal)

    let response: Response
    try {
      response = await fetch(input, init)
    } catch (error) {
      throwIfAborted(signal)
      // A consumed `Request` body also rejects with a TypeError; replaying it
      // can never succeed, so only genuine network errors on fresh bodies retry.
      const bodySpent = input instanceof Request && input.bodyUsed
      if (!isNetworkError(error) || bodySpent || failures + 1 >= maxAttempts) {
        throw error
      }

      if (isOffline()) {
        // Wait for connectivity instead of burning an attempt on a dead network.
        await waitForOnline(signal, error)
        continue
      }

      failures += 1
      await sleep(computeDelayMs(failures, undefined), signal)
      continue
    }

    if (!response.ok) {
      const canRetryStatus =
        retryStatuses &&
        isRetryableStatus(response.status) &&
        // A consumed `Request` body cannot be replayed, so retrying it would
        // throw a misleading "Body has already been used" TypeError.
        !(input instanceof Request && input.bodyUsed)
      if (canRetryStatus && failures + 1 < maxAttempts) {
        failures += 1
        const retryAfterMs = parseRetryAfterMs(
          response.headers.get("retry-after")
        )
        await response.body?.cancel().catch(() => undefined)
        await sleep(computeDelayMs(failures, retryAfterMs), signal)
        continue
      }
    }

    return response
  }
}
