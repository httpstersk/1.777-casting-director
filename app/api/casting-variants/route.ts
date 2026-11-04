import { NextResponse } from "next/server"

import {
  type CastingStreamEvent,
  castingVariantsRequestSchema,
  createNdjsonResponse,
  formatCharacterLabel,
  generateFaceVariantImage,
  regenerateVariantRequestSchema,
  resolveMediaToDataUri,
  runFaceVariationCastingAgent,
} from "@/lib/pipeline"

/** Allow up to 5 minutes for the Face Variation Casting Director agent + 10 Nano Banana Pro portraits. */
export const maxDuration = 300

/** Run in the full Node.js runtime for `just-bash` skill loading and media persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/casting-variants`
 *
 * Streams NDJSON events (`status`, `casting.plan`, `casting.variant`, `done`, `error`)
 * as the Face Variation Casting Director agent plans and generates 10 character variants
 * with Nano Banana Pro (`fal-ai/nano-banana-pro/edit`).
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

  return createNdjsonResponse<CastingStreamEvent>(
    request.signal,
    async (emit) => {
      await runFaceVariationCastingAgent({
        abortSignal: request.signal,
        emit,
        selfieDataUri: parsed.data.selfieDataUri,
        steeringNotes: parsed.data.steeringNotes,
        threadId: parsed.data.threadId,
      })
      emit({ type: "done" })
    }
  )
}

/**
 * `PUT /api/casting-variants`
 *
 * Regenerates a single 3:4 Nano Banana Pro character variant portrait from its
 * stored specification without re-running the Casting Director agent.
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

  const parsed = regenerateVariantRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      {
        details: parsed.error.flatten(),
        error: "Invalid variant regeneration payload.",
      },
      { status: 400 }
    )
  }

  try {
    const resolvedSelfieDataUri = await resolveMediaToDataUri(
      parsed.data.selfieDataUri
    )
    const result = await generateFaceVariantImage({
      abortSignal: request.signal,
      selfieDataUri: resolvedSelfieDataUri,
      threadId: parsed.data.threadId,
      variant: {
        ...parsed.data.variant,
        label: formatCharacterLabel(parsed.data.variant.variantNumber),
      },
    })

    if (result.status === "error") {
      return NextResponse.json(
        { error: result.error ?? "Variant portrait generation failed." },
        { status: 500 }
      )
    }

    return NextResponse.json(result)
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Variant portrait regeneration failed."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
