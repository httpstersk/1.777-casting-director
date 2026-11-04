import { NextResponse } from "next/server"

import {
  type BurstStreamEvent,
  burstVideosRequestSchema,
  createNdjsonResponse,
  generateBurstClip,
  regenerateBurstVideoRequestSchema,
  resolveMediaToDataUri,
  runBurstShootingDirectorAgent,
} from "@/lib/pipeline"

/** Allow up to 10 minutes for the Burst Shooting Director agent + 6 Seedance 2.5 Draft videos. */
export const maxDuration = 600

/** Run in the full Node.js runtime for `just-bash` skill loading and video persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/burst-videos`
 *
 * Streams NDJSON events (`status`, `burst.plan`, `burst.video`, `done`, `error`)
 * as the Burst Shooting Director agent stages and generates six 5-second Seedance 2.5
 * Draft burst videos (`Burst A`–`Burst F`).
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

  return createNdjsonResponse<BurstStreamEvent>(
    request.signal,
    async (emit) => {
      await runBurstShootingDirectorAgent({
        abortSignal: request.signal,
        characterSheets: parsed.data.characterSheets,
        emit,
        propSheets: parsed.data.propSheets ?? [],
        sceneBrief: parsed.data.sceneBrief,
        sceneStillDataUri: parsed.data.sceneStillDataUri,
        threadId: parsed.data.threadId,
      })
      emit({ type: "done" })
    }
  )
}

/**
 * `PUT /api/burst-videos`
 *
 * Regenerates a single 5-second Seedance 2.5 Draft burst clip from its stored
 * specification without re-running the Burst Shooting Director agent.
 */
export async function PUT(request: Request): Promise<Response> {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    )
  }

  const parsed = regenerateBurstVideoRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      {
        details: parsed.error.flatten(),
        error: "Invalid burst clip regeneration payload.",
      },
      { status: 400 }
    )
  }

  try {
    const [resolvedSceneStill, resolvedSheets, resolvedProps] =
      await Promise.all([
        resolveMediaToDataUri(parsed.data.sceneStillDataUri),
        Promise.all(
          parsed.data.characterSheets.map((sheet) =>
            resolveMediaToDataUri(sheet.sheetImageUrl)
          )
        ),
        Promise.all(
          (parsed.data.propSheets ?? []).map((prop) =>
            resolveMediaToDataUri(prop.imageUrl)
          )
        ),
      ])

    const result = await generateBurstClip({
      abortSignal: request.signal,
      burst: parsed.data.burst,
      orderedReferenceImages: [
        resolvedSceneStill,
        ...resolvedSheets,
        ...resolvedProps,
      ],
      threadId: parsed.data.threadId,
    })

    if (result.status === "error") {
      return NextResponse.json(
        { error: result.error ?? "Burst video generation failed." },
        { status: 500 }
      )
    }

    return NextResponse.json(result)
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Burst video regeneration failed."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
