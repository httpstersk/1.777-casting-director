import {
  ApiError,
  createClient,
  type WorldLabsClient,
} from "@worldlabsai/client"

/** A World failure whose message is safe to show the user, with the HTTP status to answer with. */
export class WorldStageError extends Error {
  readonly status: number

  constructor(message: string, status = 500) {
    super(message)
    this.name = "WorldStageError"
    this.status = status
  }
}

/** Returns an Atlas client for `WLT_API_KEY`, or throws a readable error when the key is missing. */
export function getWorldLabsClient(): WorldLabsClient {
  const apiKey = process.env.WLT_API_KEY?.trim()
  if (!apiKey) {
    throw new WorldStageError(
      "WLT_API_KEY is not set. Add your World Labs key to .env.local and restart the dev server.",
      503
    )
  }
  return createClient({ apiKey, userAgent: "casting-director/1.0" })
}

/** Turns an Atlas client failure into a {@link WorldStageError} carrying Atlas's own message. */
export function toWorldStageError(error: unknown): WorldStageError {
  if (error instanceof WorldStageError) return error
  if (error instanceof ApiError) {
    const status = error.response.status
    return new WorldStageError(
      `Atlas rejected the request: ${error.message.slice(0, 300)}`,
      status >= 400 && status < 500 ? status : 502
    )
  }
  const message = error instanceof Error ? error.message : String(error)
  return new WorldStageError(
    `Atlas request failed: ${message.slice(0, 300)}`,
    502
  )
}
