import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import { runPrevizLayoutAgent } from "@/lib/pipeline/agents"
import { previzLayoutRequestSchema } from "@/lib/pipeline/schemas"

/** One vision pass over the scene still and every subject, plus a single tool call. */
export const maxDuration = 120

/** Run in the full Node.js runtime for filesystem skill loading. */
export const runtime = "nodejs"

/**
 * `POST /api/previz-layout`
 *
 * Has the Previz Layout Artist lay out the floor, set pieces, placements, and
 * shot camera for the previz world. Responds with `{ layout }`.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    previzLayoutRequestSchema,
    "Invalid previz layout request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const layout = await runPrevizLayoutAgent({
      abortSignal: request.signal,
      agentProvider: parsed.data.agentProvider,
      sceneBrief: parsed.data.sceneBrief,
      sceneStillDataUri: parsed.data.sceneStillDataUri,
      sceneStillDataUris: parsed.data.sceneStillDataUris,
      sceneStyleBlend: parsed.data.sceneStyleBlend,
      subjects: parsed.data.subjects,
    })
    return NextResponse.json({ layout })
  } catch (error) {
    return handleRouteError(error, "Previz layout failed.")
  }
}
