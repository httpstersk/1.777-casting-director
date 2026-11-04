import { NextResponse } from "next/server"
import type { z } from "zod"

/**
 * Logs the full error server-side and returns a generic 500 JSON response,
 * so upstream failure detail (stack traces, file paths, provider payloads)
 * never reaches the client.
 *
 * @param error - Error caught from a route handler.
 * @param fallbackMessage - Generic message returned to the client and used for logging.
 * @returns A 500 JSON `Response`.
 */
export function handleRouteError(
  error: unknown,
  fallbackMessage: string
): Response {
  console.error(fallbackMessage, error)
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
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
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
