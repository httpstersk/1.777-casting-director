import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import { runFrameSelectsAgent } from "@/lib/pipeline/agents"
import { burstFramesRequestSchema } from "@/lib/pipeline/schemas"
import type { BurstFrameSet } from "@/lib/pipeline/types"

/** Allow up to 2 minutes for frame extraction + the Frame Selects Editor agent. */
export const maxDuration = 120

/** Run in the full Node.js runtime for ffmpeg, filesystem skill loading, and image persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/burst-frames`
 *
 * Extracts one candidate frame per detected cut from one 5-second burst clip and
 * runs the Frame Selects Editor agent to pick and persist every distinct select.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    burstFramesRequestSchema,
    "Invalid burst frames request payload."
  )
  if (parsed.response) return parsed.response

  const { agentProvider, burst, characterSheets, threadId, videoUrl } =
    parsed.data

  try {
    const frames = await runFrameSelectsAgent({
      abortSignal: request.signal,
      agentProvider,
      burst,
      characterSheets,
      threadId,
      videoUrl,
    })

    return NextResponse.json({
      burstId: burst.burstId,
      frames,
      sourceVideoUrl: videoUrl,
      status: "ready",
    } satisfies BurstFrameSet)
  } catch (error) {
    return handleRouteError(error, "Frame selection failed.")
  }
}
