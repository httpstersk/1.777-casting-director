import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import {
  runSceneCameraAnalystAgent,
  sceneCameraReportRequestSchema,
} from "@/lib/pipeline"

/** One vision pass plus a single tool call, so two minutes is plenty. */
export const maxDuration = 120

/** Run in the full Node.js runtime for `just-bash` skill loading. */
export const runtime = "nodejs"

/**
 * `POST /api/scene-camera-report`
 *
 * Reads the technical capture details of the uploaded scene still (camera,
 * lens, exposure, stock, light, and print) with the Scene Camera Analyst
 * agent. Responds with `{ report }`.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    sceneCameraReportRequestSchema,
    "Invalid scene camera report request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const report = await runSceneCameraAnalystAgent({
      abortSignal: request.signal,
      agentProvider: parsed.data.agentProvider,
      sceneStillDataUri: parsed.data.sceneStillDataUri,
    })
    return NextResponse.json({ report })
  } catch (error) {
    return handleRouteError(error, "Scene camera analysis failed.")
  }
}
