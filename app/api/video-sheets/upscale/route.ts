import { jsonError, parseJsonBody } from "@/lib/api/route-helpers"
import { completeVideoSheetDraft } from "@/lib/pipeline/draft-completion"
import { upscaleVideoSheetRequestSchema } from "@/lib/pipeline/schemas"
import { getErrorMessage } from "@/lib/utils"

/** Allow up to 10 minutes for fal to complete a 480p video sheet draft at 1080p. */
export const maxDuration = 600

/** Run in the full Node.js runtime for video persistence to `public/generated/`. */
export const runtime = "nodejs"

/**
 * `POST /api/video-sheets/upscale`
 *
 * Completes one 480p Character Video Sheet draft at 1080p from its fal
 * `draft_id` and returns the persisted `{ videoUrl }`.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    upscaleVideoSheetRequestSchema,
    "Invalid video sheet upscale payload."
  )
  if (parsed.response) return parsed.response

  try {
    const result = await completeVideoSheetDraft({
      abortSignal: request.signal,
      draftId: parsed.data.draftId,
      draftModelId: parsed.data.draftModelId,
      slot: parsed.data.slot,
      threadId: parsed.data.threadId,
    })
    return Response.json(result)
  } catch (error) {
    if (request.signal.aborted) {
      return jsonError(499, "Video sheet upscale was cancelled.")
    }
    console.error("Video sheet upscale failed.", error)
    return jsonError(
      502,
      getErrorMessage(error, "Video sheet 1080p upscale failed.")
    )
  }
}
