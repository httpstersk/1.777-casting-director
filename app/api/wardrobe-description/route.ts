import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import { wardrobeDescriptionRequestSchema } from "@/lib/pipeline/schemas"
import { analyzeWardrobeImages } from "@/lib/pipeline/wardrobe-analysis"

/** Single vision pass with no tool loop. */
export const maxDuration = 60

/** Run in the full Node.js runtime for local `/generated/...` media resolution. */
export const runtime = "nodejs"

/**
 * `POST /api/wardrobe-description`
 *
 * Analyzes uploaded wardrobe reference image(s) and returns a concise
 * single-line outfit description `{ description }` to prefill the Step 01
 * wardrobe input.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    wardrobeDescriptionRequestSchema,
    "Invalid wardrobe description request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const description = await analyzeWardrobeImages({
      abortSignal: request.signal,
      agentProvider: parsed.data.agentProvider,
      wardrobeImages: parsed.data.wardrobeImages,
    })
    return NextResponse.json({ description })
  } catch (error) {
    return handleRouteError(error, "Wardrobe analysis failed.")
  }
}
