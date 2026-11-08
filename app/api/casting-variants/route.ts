import {
  handleRouteError,
  parseJsonBody,
  settledResultResponse,
} from "@/lib/api/route-helpers"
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

/** Allow up to 5 minutes for the Face Variation Casting Director agent + 10 Seedream 5.0 Pro portraits. */
export const maxDuration = 300

/** Run in the full Node.js runtime for `just-bash` skill loading and media persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/casting-variants`
 *
 * Streams NDJSON events (`status`, `casting.plan`, `casting.variant`, `done`, `error`)
 * as the Face Variation Casting Director agent plans and generates 10 character variants
 * with Seedream 5.0 Pro (`bytedance/seedream/v5/pro/edit`).
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    castingVariantsRequestSchema,
    "Invalid casting variants request payload."
  )
  if (parsed.response) return parsed.response

  return createNdjsonResponse<CastingStreamEvent>(
    request.signal,
    async (emit, signal) => {
      await runFaceVariationCastingAgent({
        abortSignal: signal,
        emit,
        imageModel: parsed.data.imageModel,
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
 * Regenerates a single 3:4 Seedream 5.0 Pro character variant portrait from its
 * stored specification without re-running the Casting Director agent.
 */
export async function PUT(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    regenerateVariantRequestSchema,
    "Invalid variant regeneration payload."
  )
  if (parsed.response) return parsed.response

  try {
    const resolvedSelfieDataUri = await resolveMediaToDataUri(
      parsed.data.selfieDataUri
    )
    const result = await generateFaceVariantImage({
      abortSignal: request.signal,
      imageModel: parsed.data.imageModel,
      selfieDataUri: resolvedSelfieDataUri,
      threadId: parsed.data.threadId,
      variant: {
        ...parsed.data.variant,
        label: formatCharacterLabel(parsed.data.variant.variantNumber),
      },
    })

    return settledResultResponse(result, "Variant portrait generation failed.")
  } catch (error) {
    return handleRouteError(error, "Variant portrait regeneration failed.")
  }
}
