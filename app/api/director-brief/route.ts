import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import {
  directorBriefDraftRequestSchema,
  draftDirectorBrief,
} from "@/lib/pipeline"

/** A single text generation, so a minute is plenty. */
export const maxDuration = 60

/** Run in the full Node.js runtime alongside the other pipeline routes. */
export const runtime = "nodejs"

/**
 * `POST /api/director-brief`
 *
 * Drafts the Step 08 Epic Director brief from the finished burst prompts and
 * the optional scene description. Responds with `{ brief }`.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    directorBriefDraftRequestSchema,
    "Invalid director brief draft request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const brief = await draftDirectorBrief({
      abortSignal: request.signal,
      bursts: parsed.data.bursts,
      characterLabels: parsed.data.characterLabels,
      propLabels: parsed.data.propLabels,
      sceneBrief: parsed.data.sceneBrief,
    })
    return NextResponse.json({ brief })
  } catch (error) {
    return handleRouteError(error, "Director brief drafting failed.")
  }
}
