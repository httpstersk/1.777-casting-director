import { NextResponse } from "next/server"

import { rejectUntrustedHostOrOrigin } from "@/lib/api/route-helpers"
import { fetchAllProviderBalances } from "@/lib/pipeline/providers/balance"

/** Run in the full Node.js runtime to read the local credentials file. */
export const runtime = "nodejs"

/**
 * `GET /api/provider-balances`
 *
 * Reports the remaining credits each provider returns for its configured key.
 * Only amounts and states are returned, never keys or account details.
 */
export async function GET(request: Request): Promise<Response> {
  const rejection = rejectUntrustedHostOrOrigin(request)
  if (rejection) return rejection

  return NextResponse.json(await fetchAllProviderBalances(request.signal), {
    headers: { "Cache-Control": "no-store" },
  })
}
