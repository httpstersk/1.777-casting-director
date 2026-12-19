import { NextResponse } from "next/server"

import {
  handleRouteError,
  parseJsonBody,
  rejectUntrustedHostOrOrigin,
} from "@/lib/api/route-helpers"
import {
  clearProviderKeyRequestSchema,
  saveProviderKeyRequestSchema,
} from "@/lib/pipeline/schemas"
import {
  clearSavedProviderApiKey,
  getAllProviderKeyStatuses,
  type ProviderKeyStatus,
  saveProviderApiKey,
} from "@/lib/pipeline/providers/provider-credentials"

/** Run in the full Node.js runtime to read and write the local `0600` credentials file. */
export const runtime = "nodejs"

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const

function noStore(body: unknown): Response {
  return NextResponse.json(body, { headers: NO_STORE_HEADERS })
}

/**
 * `GET /api/provider-keys`
 *
 * Reports, per media provider (fal, Replicate, Pika API, Sunra), whether a key is
 * configured, without ever exposing the raw secret.
 */
export function GET(request: Request): Response {
  const rejection = rejectUntrustedHostOrOrigin(request)
  if (rejection) return rejection

  return noStore(getAllProviderKeyStatuses())
}

/** `PUT /api/provider-keys` saves one provider's key locally (`0600`). Returns that provider's status. */
export async function PUT(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    saveProviderKeyRequestSchema,
    "Invalid provider API key."
  )
  if (parsed.response) return parsed.response

  try {
    const status: ProviderKeyStatus = await saveProviderApiKey(
      parsed.data.provider,
      parsed.data.apiKey
    )
    return noStore(status)
  } catch (error) {
    return handleRouteError(error, "Failed to save provider API key.")
  }
}

/** `DELETE /api/provider-keys` removes one provider's UI-saved key. Returns that provider's status. */
export async function DELETE(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    clearProviderKeyRequestSchema,
    "Invalid provider API key removal request."
  )
  if (parsed.response) return parsed.response

  try {
    return noStore(await clearSavedProviderApiKey(parsed.data.provider))
  } catch (error) {
    return handleRouteError(error, "Failed to remove provider API key.")
  }
}
