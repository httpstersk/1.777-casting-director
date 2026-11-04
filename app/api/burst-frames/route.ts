import { NextResponse } from "next/server"

import {
  type BurstFrameSet,
  burstFramesRequestSchema,
  runFrameSelectsAgent,
} from "@/lib/pipeline"

/** Allow up to 2 minutes for frame extraction + the Frame Selects Editor agent. */
export const maxDuration = 120

/** Run in the full Node.js runtime for ffmpeg, `just-bash` skill loading, and image persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/burst-frames`
 *
 * Extracts evenly spaced candidate frames from one 5-second burst clip and runs
 * the Frame Selects Editor agent to pick and persist up to 6 distinct selects.
 */
export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    )
  }

  const parsed = burstFramesRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      {
        details: parsed.error.flatten(),
        error: "Invalid burst frames request payload.",
      },
      { status: 400 }
    )
  }

  const { burst, characterSheets, threadId, videoUrl } = parsed.data

  try {
    const frames = await runFrameSelectsAgent({
      abortSignal: request.signal,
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
    const message =
      error instanceof Error ? error.message : "Frame selection failed."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
