import { NextResponse } from "next/server"

import {
  burstVideosRequestSchema,
  runBurstShootingDirectorAgent,
} from "@/lib/pipeline"

/** Allow up to 10 minutes for the Burst Shooting Director agent + 6 Seedance 2.5 Draft videos. */
export const maxDuration = 600

/** Run in the full Node.js runtime for `just-bash` skill loading and video persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/burst-videos`
 *
 * Runs the Burst Shooting Director agent using the uploaded 16:9 Scene Visual Still (`@Image 1`),
 * the background-generated 16:9 Three-Panel Body Composite character sheets (`@Image 2..N`),
 * and the optional scene brief to produce six 5-second Seedance 2.5 Draft burst videos.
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

  const parsed = burstVideosRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      {
        details: parsed.error.flatten(),
        error: "Invalid burst videos request payload.",
      },
      { status: 400 }
    )
  }

  try {
    const result = await runBurstShootingDirectorAgent({
      abortSignal: request.signal,
      characterSheets: parsed.data.characterSheets,
      sceneBrief: parsed.data.sceneBrief,
      sceneStillDataUri: parsed.data.sceneStillDataUri,
    })

    return NextResponse.json(result)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Burst Shooting Director failed."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
