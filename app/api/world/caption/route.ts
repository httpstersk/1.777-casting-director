import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import { worldCaptionRequestSchema } from "@/lib/pipeline"
import { captionWorldStill } from "@/lib/pipeline/world/caption"

/** One vision call. */
export const maxDuration = 120

export const runtime = "nodejs"

/**
 * `POST /api/world/caption`
 *
 * Describes the scene still as a finished scene for Atlas Chisel, applying the
 * brief's look changes, and answers with `{ caption }`.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    worldCaptionRequestSchema,
    "Invalid world caption request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const caption = await captionWorldStill({
      abortSignal: request.signal,
      brief: parsed.data.brief,
      sceneStillUrl: parsed.data.sceneStillUrl,
    })
    return NextResponse.json({ caption })
  } catch (error) {
    return handleRouteError(error, "Captioning the scene still failed.")
  }
}
