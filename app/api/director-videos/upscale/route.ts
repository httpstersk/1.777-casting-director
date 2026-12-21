import { jsonError, parseJsonBody } from "@/lib/api/route-helpers"
import { completeDirectorDraft } from "@/lib/pipeline/draft-completion"
import { upscaleDirectorVideoRequestSchema } from "@/lib/pipeline/schemas"
import { getErrorMessage } from "@/lib/utils"

/** Allow up to 10 minutes for fal to render and deliver a 30s clip at 1080p. */
export const maxDuration = 600

/** Run in the full Node.js runtime for video persistence to `public/generated/`. */
export const runtime = "nodejs"

/**
 * `POST /api/director-videos/upscale`
 *
 * Completes one 480p Director draft at 1080p from its fal `draft_id`
 * and returns the persisted `{ videoUrl }`. fal rejects expired drafts and
 * drafts owned by another account; that message is returned to the client.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    upscaleDirectorVideoRequestSchema,
    "Invalid director upscale payload."
  )
  if (parsed.response) return parsed.response

  try {
    const result = await completeDirectorDraft({
      abortSignal: request.signal,
      draftId: parsed.data.draftId,
      draftModelId: parsed.data.draftModelId,
      threadId: parsed.data.threadId,
      variationNumber: parsed.data.variationNumber,
    })

    return Response.json(result)
  } catch (error) {
    if (request.signal.aborted) {
      return jsonError(499, "Director upscale was cancelled.")
    }
    console.error("Director upscale failed.", error)
    return jsonError(502, getErrorMessage(error, "Director upscale failed."))
  }
}
