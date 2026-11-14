import { NextResponse } from "next/server"

import {
  handleRouteError,
  jsonError,
  parseJsonBody,
} from "@/lib/api/route-helpers"
import { worldStatusRequestSchema } from "@/lib/pipeline"
import { WorldStageError } from "@/lib/pipeline/world/atlas-client"
import { readWorldOperation } from "@/lib/pipeline/world/world-builder"

/** A finished splat is downloaded before the answer, which can take a while for a refined one. */
export const maxDuration = 300

/** File downloads and writes need the full Node.js runtime. */
export const runtime = "nodejs"

/**
 * `POST /api/world/status`
 *
 * Reads one Atlas operation. Answers `{ status: "running" }` while it runs,
 * `{ status: "error", error }` when Atlas reports a failure, and
 * `{ status: "done", ... }` with the saved local files once it finishes.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    worldStatusRequestSchema,
    "Invalid world status payload."
  )
  if (parsed.response) return parsed.response

  try {
    const result = await readWorldOperation({
      abortSignal: request.signal,
      operationId: parsed.data.operationId,
      round: parsed.data.round,
      stage: parsed.data.stage,
      threadId: parsed.data.threadId,
    })
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof WorldStageError) {
      return jsonError(error.status, error.message)
    }
    return handleRouteError(error, "World status failed.")
  }
}
