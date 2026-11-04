import { NextResponse } from "next/server"

import {
  characterSheetRequestSchema,
  formatCharacterLabel,
  generateCharacterSheetWithSunburst,
} from "@/lib/pipeline"

/** Allow up to 5 minutes for GPT Image 2.5 Sunburst high-res 16:9 composite generation. */
export const maxDuration = 300

/** Run in the full Node.js runtime for media resolution and persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/character-sheets`
 *
 * Generates a 16:9 Three-Panel Body Composite character reference sheet
 * (`Body Front` headless, `Rear` full-body, `Portrait` chest-up) from a selected
 * Nano Banana Pro variant using GPT Image 2.5 Sunburst (`openai/gpt-image-2.5/sunburst/edit`).
 */
export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    )
  }

  const parsed = characterSheetRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      {
        details: parsed.error.flatten(),
        error: "Invalid character sheet request payload.",
      },
      { status: 400 }
    )
  }

  try {
    const result = await generateCharacterSheetWithSunburst({
      abortSignal: request.signal,
      label: formatCharacterLabel(parsed.data.variantNumber),
      threadId: parsed.data.threadId,
      transformation: parsed.data.transformation,
      variantImageUrl: parsed.data.variantImageUrl,
      variantNumber: parsed.data.variantNumber,
      wardrobe: parsed.data.wardrobe,
    })

    return NextResponse.json(result)
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Character sheet generation failed."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
