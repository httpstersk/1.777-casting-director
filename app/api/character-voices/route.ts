import { NextResponse } from "next/server"

import {
  handleRouteError,
  jsonError,
  parseJsonBody,
} from "@/lib/api/route-helpers"
import { uploadCharacterVoiceRequestSchema } from "@/lib/pipeline/schemas"
import { persistCharacterVoice, VoiceUploadError } from "@/lib/pipeline/voice-audio"

/** Run in the full Node.js runtime for ffmpeg and local filesystem media operations. */
export const runtime = "nodejs"

/**
 * `POST /api/character-voices`
 *
 * Converts an uploaded MP3, WAV, or M4A to a small mono MP3 (cut at 30 seconds),
 * stores it under the thread's uploads, and returns its public URL and duration.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    uploadCharacterVoiceRequestSchema,
    "Invalid character voice upload payload."
  )
  if (parsed.response) return parsed.response

  try {
    const voice = await persistCharacterVoice({
      dataUri: parsed.data.dataUri,
      slot: parsed.data.slot,
      threadId: parsed.data.threadId,
    })
    return NextResponse.json(voice)
  } catch (error) {
    if (error instanceof VoiceUploadError) return jsonError(400, error.message)
    return handleRouteError(error, "Failed to store the character voice.")
  }
}
