import { NextResponse } from "next/server"
import type { z } from "zod"

import { isCodexProviderError } from "@/lib/pipeline/codex-app-server"
import { isProviderApiKeyMissingError } from "@/lib/pipeline/providers/provider-credentials"

/**
 * Logs the full error server-side and returns a generic 500 JSON response,
 * so upstream failure detail (stack traces, file paths, provider payloads)
 * never reaches the client. Safe, user-actionable {@link CodexProviderError}
 * instances preserve their public message and HTTP status (fail-fast).
 *
 * @param error - Error caught from a route handler.
 * @param fallbackMessage - Generic message returned to the client and used for logging.
 * @returns A JSON error `Response`.
 */
export function handleRouteError(
  error: unknown,
  fallbackMessage: string
): Response {
  console.error(fallbackMessage, error)
  if (isCodexProviderError(error)) {
    return jsonError(error.httpStatus, error.publicMessage)
  }
  if (isProviderApiKeyMissingError(error)) {
    return jsonError(error.httpStatus, error.publicMessage)
  }
  return jsonError(500, fallbackMessage)
}

/**
 * Builds a JSON error `Response` with an `{ error, details? }` body.
 *
 * @param status - HTTP status code.
 * @param message - Human-readable error message.
 * @param details - Optional structured details (e.g. a flattened zod error).
 * @returns A JSON `Response`.
 */
export function jsonError(
  status: number,
  message: string,
  details?: unknown
): Response {
  return NextResponse.json(
    details === undefined ? { error: message } : { details, error: message },
    { status }
  )
}

const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "[::1]", "localhost"])

/** Extra hostnames (comma-separated, no port) allowed via `ALLOWED_HOSTS`, e.g. a LAN name. */
function isAllowedHostname(hostname: string): boolean {
  if (LOOPBACK_HOSTNAMES.has(hostname)) return true
  return (process.env.ALLOWED_HOSTS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(hostname)
}

function hostnameOf(hostHeader: string): string | null {
  try {
    return new URL(`http://${hostHeader}`).hostname.toLowerCase()
  } catch {
    return null
  }
}

function originHostOf(origin: string): string | null {
  try {
    return new URL(origin).host.toLowerCase()
  } catch {
    return null
  }
}

/**
 * Validates `Host`, `Sec-Fetch-Site`, and `Origin` against the loopback /
 * `ALLOWED_HOSTS` policy. Exported for local read-only `GET` routes that do
 * not carry a JSON body.
 */
export function rejectUntrustedHostOrOrigin(request: Request): Response | null {
  const host = request.headers.get("host")
  const hostname = host ? hostnameOf(host) : null
  if (!host || !hostname || !isAllowedHostname(hostname)) {
    return jsonError(403, "Request host is not allowed.")
  }

  const fetchSite = request.headers.get("sec-fetch-site")
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return jsonError(403, "Cross-site requests are not allowed.")
  }

  const origin = request.headers.get("origin")
  if (origin && originHostOf(origin) !== host.toLowerCase()) {
    return jsonError(403, "Cross-origin requests are not allowed.")
  }

  return null
}

/**
 * Returns a 4xx `Response` when the request could be a cross-site or
 * DNS-rebinding attempt against this unauthenticated local API, else `null`.
 *
 * Requires a JSON `Content-Type` (so a cross-origin "simple" `text/plain`
 * POST cannot reach `request.json()`), a trusted `Host`, and, when the browser
 * sends one, an `Origin` matching that `Host`.
 */
function rejectUntrustedRequest(request: Request): Response | null {
  const contentType = request.headers.get("content-type") ?? ""
  if (!/^application\/json\s*(;|$)/i.test(contentType)) {
    return jsonError(415, "Content-Type must be application/json.")
  }

  return rejectUntrustedHostOrOrigin(request)
}

/** Discriminated parse result returned by {@link parseJsonBody}. */
export type ParsedJsonBody<TSchema extends z.ZodTypeAny> =
  | { data: z.infer<TSchema>; response?: undefined }
  | { data?: undefined; response: Response }

/**
 * Parses a request body as JSON and validates it against `schema`, returning
 * either the validated data or a ready-to-return 400 `Response`.
 *
 * Replaces the try/catch-`.json()`-then-`safeParse` block that was
 * previously duplicated in every route handler.
 *
 * @param request - Incoming route request.
 * @param schema - Zod schema the parsed JSON body must satisfy.
 * @param invalidMessage - Message returned when the body fails validation.
 * @returns The validated data, or a 400 JSON response describing the failure.
 */
export async function parseJsonBody<TSchema extends z.ZodTypeAny>(
  request: Request,
  schema: TSchema,
  invalidMessage: string
): Promise<ParsedJsonBody<TSchema>> {
  const rejection = rejectUntrustedRequest(request)
  if (rejection) return { response: rejection }

  const invalidJson = Symbol("invalid JSON")
  const rawBody: unknown = await request.json().catch(() => invalidJson)
  if (rawBody === invalidJson) {
    return { response: jsonError(400, "Request body must be valid JSON.") }
  }

  const parsed = schema.safeParse(rawBody)
  if (!parsed.success) {
    return {
      response: jsonError(400, invalidMessage, parsed.error.flatten()),
    }
  }

  return { data: parsed.data as z.infer<TSchema> }
}

/**
 * Converts a settled result carrying a `status: "error"` discriminant into a
 * 500 JSON response using its own `error` message, or returns the result
 * itself as a 200 JSON response when it succeeded.
 *
 * @param result - A settled result with `status` and an optional `error` field.
 * @param fallbackMessage - Message used when `result.error` is empty.
 * @returns A JSON `Response`.
 */
export function settledResultResponse<
  TResult extends { error?: string; status: string },
>(result: TResult, fallbackMessage: string): Response {
  if (result.status === "error") {
    return jsonError(500, result.error || fallbackMessage)
  }
  return NextResponse.json(result)
}
