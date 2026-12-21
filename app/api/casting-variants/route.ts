import { guardMediaRequest } from "@/lib/api/media-provider-guard"
import {
  handleRouteError,
  parseJsonBody,
  settledResultResponse,
} from "@/lib/api/route-helpers"
import { runFaceVariationCastingAgent } from "@/lib/pipeline/agents"
import { formatCharacterLabel } from "@/lib/pipeline/constants"
import type { CastingStreamEvent } from "@/lib/pipeline/events"
import { resolveMediaToDataUri } from "@/lib/pipeline/media-storage"
import { castingVariantsRequestSchema, regenerateVariantRequestSchema } from "@/lib/pipeline/schemas"
import { createNdjsonResponse } from "@/lib/pipeline/stream"
import { generateFaceVariantImage, normalizeSelfieInputs } from "@/lib/pipeline/tools"

/** Allow up to 5 minutes for the Face Variation Casting Director agent + 10 casting portraits. */
export const maxDuration = 300

/** Run in the full Node.js runtime for filesystem skill loading and media persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/casting-variants`
 *
 * Streams NDJSON events (`status`, `casting.plan`, `casting.variant`, `done`, `error`)
 * as the Face Variation Casting Director agent plans and generates 10 character variants
 * on the requested fal.ai image model (Nano Banana 3 by default).
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    castingVariantsRequestSchema,
    "Invalid casting variants request payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data)
  if (media.response) return media.response
  media.enter()

  return createNdjsonResponse<CastingStreamEvent>(
    request.signal,
    async (emit, signal) => {
      await runFaceVariationCastingAgent({
        abortSignal: signal,
        agentProvider: parsed.data.agentProvider,
        emit,
        imageModel: parsed.data.imageModel,
        propSheets: parsed.data.propSheets,
        selfieDataUri: parsed.data.selfieDataUri,
        selfieDataUris: parsed.data.selfieDataUris,
        steeringNotes: parsed.data.steeringNotes,
        threadId: parsed.data.threadId,
        vividness: parsed.data.vividness,
        wardrobeImages: parsed.data.wardrobeImages,
        wardrobeNotes: parsed.data.wardrobeNotes,
      })
      emit({ type: "done" })
    }
  )
}

/**
 * `PUT /api/casting-variants`
 *
 * Regenerates a single 3:4 character variant portrait from its
 * stored specification without re-running the Casting Director agent.
 */
export async function PUT(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    regenerateVariantRequestSchema,
    "Invalid variant regeneration payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data)
  if (media.response) return media.response
  media.enter()

  try {
    const inputSelfies = normalizeSelfieInputs(
      parsed.data.selfieDataUri,
      parsed.data.selfieDataUris
    )
    const [
      resolvedSelfieDataUris,
      resolvedWardrobeDataUris,
      resolvedPropSheets,
    ] = await Promise.all([
      Promise.all(inputSelfies.map((image) => resolveMediaToDataUri(image))),
      Promise.all(
        (parsed.data.wardrobeImages ?? []).map((image) =>
          resolveMediaToDataUri(image)
        )
      ),
      Promise.all(
        (parsed.data.propSheets ?? []).map(async (prop) => ({
          dataUri: await resolveMediaToDataUri(prop.imageUrl),
          label: prop.label.trim() || "Prop",
        }))
      ),
    ])
    const result = await generateFaceVariantImage({
      abortSignal: request.signal,
      imageModel: parsed.data.imageModel,
      propSheets: resolvedPropSheets,
      selfieDataUri: resolvedSelfieDataUris[0]!,
      selfieDataUris: resolvedSelfieDataUris,
      threadId: parsed.data.threadId,
      variant: {
        ...parsed.data.variant,
        label: formatCharacterLabel(parsed.data.variant.variantNumber),
      },
      wardrobeDataUris: resolvedWardrobeDataUris,
    })

    return settledResultResponse(result, "Variant portrait generation failed.")
  } catch (error) {
    return handleRouteError(error, "Variant portrait regeneration failed.")
  }
}
