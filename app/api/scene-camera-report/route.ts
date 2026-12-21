import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import {
  runSceneCameraAnalystAgent,
  runSceneMoodBoardAnalystAgent,
} from "@/lib/pipeline/agents"
import { normalizeSceneInputs } from "@/lib/pipeline/burst-references"
import { sceneCameraReportRequestSchema } from "@/lib/pipeline/schemas"

/** One vision pass plus a single tool call, so two minutes is plenty. */
export const maxDuration = 120

/** Run in the full Node.js runtime for filesystem skill loading. */
export const runtime = "nodejs"

/**
 * `POST /api/scene-camera-report`
 *
 * - Single scene still (1 image): reads the technical capture details with the
 *   Scene Camera Analyst agent and responds with `{ mode: "single", report }`.
 * - Mood board (2–6 images): analyses and blends the visual styles across all
 *   images with the Scene Mood Board Analyst agent and responds with
 *   `{ mode: "mood-board", report }`.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    sceneCameraReportRequestSchema,
    "Invalid scene camera report request payload."
  )
  if (parsed.response) return parsed.response

  const sceneRefs = normalizeSceneInputs(
    parsed.data.sceneStillDataUri,
    parsed.data.sceneStillDataUris
  )

  try {
    if (sceneRefs.length > 1) {
      const report = await runSceneMoodBoardAnalystAgent({
        abortSignal: request.signal,
        agentProvider: parsed.data.agentProvider,
        sceneStillDataUris: sceneRefs,
      })
      return NextResponse.json({ mode: "mood-board" as const, report })
    }

    const report = await runSceneCameraAnalystAgent({
      abortSignal: request.signal,
      agentProvider: parsed.data.agentProvider,
      sceneStillDataUri: sceneRefs[0]!,
    })
    return NextResponse.json({ mode: "single" as const, report })
  } catch (error) {
    return handleRouteError(error, "Scene style & camera analysis failed.")
  }
}
