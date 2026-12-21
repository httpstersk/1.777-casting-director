import { NextResponse } from "next/server"

import { guardMediaRequest } from "@/lib/api/media-provider-guard"
import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import { resolveCharacterLabel } from "@/lib/pipeline/constants"
import { characterSheetRequestSchema } from "@/lib/pipeline/schemas"
import { generateCharacterSheet } from "@/lib/pipeline/tools"

/** Allow up to 5 minutes for high-res 16:9 composite generation. */
export const maxDuration = 300

/** Run in the full Node.js runtime for media resolution and persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/character-sheets`
 *
 * Generates a 16:9 Three-Panel Body Composite character reference sheet
 * (`Body Front` headless, `Rear` full-body, `Portrait` chest-up) from a selected
 * 3:4 variant portrait on the requested image model (Nano Banana 3,
 * Seedream 5.5, or GPT Image 2.6 Sunburst).
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    characterSheetRequestSchema,
    "Invalid character sheet request payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data)
  if (media.response) return media.response
  media.enter()

  try {
    const result = await generateCharacterSheet({
      abortSignal: request.signal,
      facialWireframe: parsed.data.facialWireframe,
      imageModel: parsed.data.imageModel,
      label: resolveCharacterLabel(
        parsed.data.variantNumber,
        parsed.data.label
      ),
      propSheets: parsed.data.propSheets,
      referenceImageUrls: parsed.data.referenceImageUrls,
      referenceMode: parsed.data.referenceMode,
      sceneLightingImageUrl: parsed.data.sceneLightingImageUrl,
      sceneLightingStyleNote: parsed.data.sceneLightingStyleNote,
      threadId: parsed.data.threadId,
      transformation: parsed.data.transformation,
      variantImageUrl: parsed.data.variantImageUrl,
      variantNumber: parsed.data.variantNumber,
      wardrobe: parsed.data.wardrobe,
      wardrobeImageUrls: parsed.data.wardrobeImageUrls,
    })

    return NextResponse.json(result)
  } catch (error) {
    return handleRouteError(error, "Character sheet generation failed.")
  }
}
