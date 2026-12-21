import { jsonError, parseJsonBody } from "@/lib/api/route-helpers"
import { completeBurstDraft } from "@/lib/pipeline/draft-completion"
import { upscaleBurstVideoRequestSchema } from "@/lib/pipeline/schemas"
import { getErrorMessage } from "@/lib/utils"

/** Allow up to 10 minutes for fal to render and deliver a completed 1080p burst clip. */
export const maxDuration = 600

/** Run in the full Node.js runtime for video persistence to `public/generated/`. */
export const runtime = "nodejs"

/**
 * `POST /api/burst-videos/upscale`
 *
 * Completes one 480p burst draft at 1080p from its fal `draft_id`
 * and returns the persisted `{ videoUrl }`. fal rejects expired drafts and
 * drafts owned by another account; that message is returned to the client.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    upscaleBurstVideoRequestSchema,
    "Invalid burst upscale payload."
  )
  if (parsed.response) return parsed.response

  try {
    const result = await completeBurstDraft({
      abortSignal: request.signal,
      burstId: parsed.data.burstId,
      draftId: parsed.data.draftId,
      draftModelId: parsed.data.draftModelId,
      threadId: parsed.data.threadId,
    })

    return Response.json(result)
  } catch (error) {
    if (request.signal.aborted) {
      return jsonError(499, "Burst upscale was cancelled.")
    }
    console.error("Burst upscale failed.", error)
    return jsonError(502, getErrorMessage(error, "Burst upscale failed."))
  }
}
