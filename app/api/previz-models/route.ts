import { NextResponse } from "next/server"

import { guardMediaRequest } from "@/lib/api/media-provider-guard"
import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import { buildPrevizModel } from "@/lib/pipeline/previz-models"
import { previzModelRequestSchema } from "@/lib/pipeline/schemas"

/** A character needs an image render and then a queued image-to-3D job. */
export const maxDuration = 600

/** Run in the full Node.js runtime for file persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/previz-models`
 *
 * Builds the 3D mesh for one character or prop. Responds with `{ modelUrl }`.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    previzModelRequestSchema,
    "Invalid previz model request payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data, ["previzMesh"])
  if (media.response) return media.response
  media.enter()

  try {
    const { modelUrl } = await buildPrevizModel({
      abortSignal: request.signal,
      imageModel: parsed.data.imageModel,
      kind: parsed.data.kind,
      label: parsed.data.label,
      sourceImageUrl: parsed.data.sourceImageUrl,
      threadId: parsed.data.threadId,
    })
    return NextResponse.json({ modelUrl })
  } catch (error) {
    return handleRouteError(error, "Previz model build failed.")
  }
}
