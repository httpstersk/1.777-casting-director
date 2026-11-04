import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import {
  directorStoryIdeasRequestSchema,
  draftDirectorStoryIdeas,
} from "@/lib/pipeline"

/** A single structured generation, so a minute is plenty. */
export const maxDuration = 60

/** Run in the full Node.js runtime alongside the other pipeline routes. */
export const runtime = "nodejs"

/**
 * `POST /api/director-story-ideas`
 *
 * Suggests one Simplified Technical English logline per genre for the Step 08
 * Epic Director brief from the finished burst prompts and the optional scene
 * description. Responds with `{ ideas }`.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    directorStoryIdeasRequestSchema,
    "Invalid director story ideas request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const ideas = await draftDirectorStoryIdeas({
      abortSignal: request.signal,
      bursts: parsed.data.bursts,
      characterLabels: parsed.data.characterLabels,
      propLabels: parsed.data.propLabels,
      sceneBrief: parsed.data.sceneBrief,
    })
    return NextResponse.json({ ideas })
  } catch (error) {
    return handleRouteError(error, "Director story ideas drafting failed.")
  }
}
