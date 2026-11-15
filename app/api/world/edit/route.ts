import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import { worldEditRequestSchema } from "@/lib/pipeline"
import { editWorldStill } from "@/lib/pipeline/world/still-edit"

/** One image edit on the selected image model. */
export const maxDuration = 300

export const runtime = "nodejs"

/**
 * `POST /api/world/edit`
 *
 * Paints the objects named in the scene brief into the scene still and
 * answers with the saved image as `{ editedStillUrl }`.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    worldEditRequestSchema,
    "Invalid world edit request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const editedStillUrl = await editWorldStill({
      abortSignal: request.signal,
      brief: parsed.data.brief,
      imageModel: parsed.data.imageModel,
      sceneStillUrl: parsed.data.sceneStillUrl,
      threadId: parsed.data.threadId,
    })
    return NextResponse.json({ editedStillUrl })
  } catch (error) {
    return handleRouteError(error, "Editing the scene still failed.")
  }
}
