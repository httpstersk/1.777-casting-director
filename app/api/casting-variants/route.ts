import { NextResponse } from "next/server"

import {
  castingVariantsRequestSchema,
  runFaceVariationCastingAgent,
} from "@/lib/pipeline"

/** Allow up to 5 minutes for the Face Variation Casting Director agent + 10 Nano Banana Pro portraits. */
export const maxDuration = 300

/** Run in the full Node.js runtime for `just-bash` skill loading and media persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/casting-variants`
 *
 * Runs the Face Variation Casting Director agent on an uploaded selfie and returns
 * 10 character variants generated with Nano Banana Pro (`fal-ai/nano-banana-pro/edit`).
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

  const parsed = castingVariantsRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      {
        details: parsed.error.flatten(),
        error: "Invalid casting variants request payload.",
      },
      { status: 400 }
    )
  }

  try {
    const result = await runFaceVariationCastingAgent({
      abortSignal: request.signal,
      selfieDataUri: parsed.data.selfieDataUri,
      steeringNotes: parsed.data.steeringNotes,
    })

    return NextResponse.json(result)
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Face Variation Casting Director failed."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
