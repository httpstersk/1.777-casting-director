import { NextResponse } from "next/server"

import {
  handleRouteError,
  jsonError,
  parseJsonBody,
} from "@/lib/api/route-helpers"
import { worldStartRequestSchema } from "@/lib/pipeline"
import { WorldStageError } from "@/lib/pipeline/world/atlas-client"
import {
  startWorldMesh,
  startWorldPose,
  startWorldSplats,
  startWorldViews,
} from "@/lib/pipeline/world/world-builder"

/** Views reproject the depth into every camera and upload the maps before submitting, which can take a while. */
export const maxDuration = 120

/** Decoding EXR depth and writing files need the full Node.js runtime. */
export const runtime = "nodejs"

/**
 * `POST /api/world`
 *
 * Submits one Atlas stage (pose, views, splats, or mesh) and answers with the Atlas
 * operation id as `{ operationId }`. It does not wait: a refined splat takes
 * longer than a request lives, so the client polls `/api/world/status`. The
 * client's idempotency key makes a retried submission return the same
 * operation instead of a second charge.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    worldStartRequestSchema,
    "Invalid world request payload."
  )
  if (parsed.response) return parsed.response

  const body = parsed.data
  try {
    const common = { abortSignal: request.signal, threadId: body.threadId }
    let operationId: string
    switch (body.stage) {
      case "pose":
        operationId = await startWorldPose({
          ...common,
          idempotencyKey: body.idempotencyKey,
          sceneStillDataUri: body.sceneStillDataUri,
        })
        break
      case "views":
        operationId = await startWorldViews({
          ...common,
          idempotencyKey: body.idempotencyKey,
          matchStill: body.matchStill,
          poseOperationId: body.poseOperationId,
          prompt: body.prompt,
        })
        break
      case "splats":
        operationId = await startWorldSplats({
          ...common,
          excludedViewIds: body.excludedViewIds,
          idempotencyKey: body.idempotencyKey,
          refine: body.refine,
          viewsOperationId: body.viewsOperationId,
        })
        break
      case "mesh":
        operationId = await startWorldMesh({
          ...common,
          idempotencyKey: body.idempotencyKey,
          splatOperationId: body.splatOperationId,
        })
        break
    }
    return NextResponse.json({ operationId })
  } catch (error) {
    if (error instanceof WorldStageError) {
      return jsonError(error.status, error.message)
    }
    return handleRouteError(error, "World stage failed.")
  }
}
