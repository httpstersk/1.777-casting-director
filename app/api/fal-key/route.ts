import { NextResponse } from "next/server"

import {
  handleRouteError,
  parseJsonBody,
  rejectUntrustedHostOrOrigin,
} from "@/lib/api/route-helpers"
import {
  clearFalKeyRequestSchema,
  clearSavedFalApiKey,
  type FalKeyStatus,
  getFalKeyStatus,
  saveFalApiKey,
  saveFalKeyRequestSchema,
} from "@/lib/pipeline"

/** Run in the full Node.js runtime to read and write the local `0600` credentials file. */
export const runtime = "nodejs"

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const

function statusResponse(status: FalKeyStatus): Response {
  return NextResponse.json(status, { headers: NO_STORE_HEADERS })
}

/**
 * `GET /api/fal-key`
 *
 * Reports whether a fal.ai API key is configured on this local server (UI
 * override or `FAL_API_KEY` / `FAL_KEY` environment variable) without ever
 * exposing the raw secret.
 */
export function GET(request: Request): Response {
  const rejection = rejectUntrustedHostOrOrigin(request)
  if (rejection) return rejection

  return statusResponse(getFalKeyStatus())
}

/**
 * `PUT /api/fal-key`
 *
 * Saves a fal.ai API key locally on the server (`0600` permissions) so all
 * fal-backed image, 3D previz, and video routes use it immediately.
 */
export async function PUT(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    saveFalKeyRequestSchema,
    "Invalid fal.ai API key."
  )
  if (parsed.response) return parsed.response

  try {
    const status = await saveFalApiKey(parsed.data.apiKey)
    return statusResponse(status)
  } catch (error) {
    return handleRouteError(error, "Failed to save fal.ai API key.")
  }
}

/**
 * `DELETE /api/fal-key`
 *
 * Removes any UI-saved fal.ai API key override, falling back to `FAL_API_KEY`
 * or `FAL_KEY` from the server environment when present.
 */
export async function DELETE(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    clearFalKeyRequestSchema,
    "Invalid fal.ai API key removal request."
  )
  if (parsed.response) return parsed.response

  try {
    const status = await clearSavedFalApiKey()
    return statusResponse(status)
  } catch (error) {
    return handleRouteError(error, "Failed to remove fal.ai API key.")
  }
}
