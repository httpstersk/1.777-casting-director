import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import {
  characterSheetRequestSchema,
  generateCharacterSheetWithSunburst,
  resolveCharacterLabel,
} from "@/lib/pipeline"

/** Allow up to 5 minutes for GPT Image 2.6 Sunburst high-res 16:9 composite generation. */
export const maxDuration = 300

/** Run in the full Node.js runtime for media resolution and persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/character-sheets`
 *
 * Generates a 16:9 Three-Panel Body Composite character reference sheet
 * (`Body Front` headless, `Rear` full-body, `Portrait` chest-up) from a selected
 * Seedream 5.0 Pro variant using GPT Image 2.6 Sunburst (`openai/gpt-image-2.5/sunburst/edit`).
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    characterSheetRequestSchema,
    "Invalid character sheet request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const result = await generateCharacterSheetWithSunburst({
      abortSignal: request.signal,
      label: resolveCharacterLabel(
        parsed.data.variantNumber,
        parsed.data.label
      ),
      threadId: parsed.data.threadId,
      transformation: parsed.data.transformation,
      variantImageUrl: parsed.data.variantImageUrl,
      variantNumber: parsed.data.variantNumber,
      wardrobe: parsed.data.wardrobe,
    })

    return NextResponse.json(result)
  } catch (error) {
    return handleRouteError(error, "Character sheet generation failed.")
  }
}
