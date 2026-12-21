import { NextResponse } from "next/server"

import { guardMediaRequest } from "@/lib/api/media-provider-guard"
import {
  handleRouteError,
  jsonError,
  parseJsonBody,
} from "@/lib/api/route-helpers"
import { enhanceCharacterVoiceRequestSchema } from "@/lib/pipeline/schemas"
import { VoiceUploadError } from "@/lib/pipeline/voice-audio"
import { enhanceCharacterVoice } from "@/lib/pipeline/voice-enhance"

/** Allow up to 3 minutes for fal CDN upload, VEED Clean Audio queue completion, and local ffmpeg polish. */
export const maxDuration = 180

/** Run in the full Node.js runtime for ffmpeg and local filesystem media operations. */
export const runtime = "nodejs"

/**
 * `POST /api/character-voices/enhance`
 *
 * Runs an uploaded character voice through `veed/clean-audio` on fal.ai and
 * applies a local `ffmpeg-static` de-muffle + loudness polish pass, persisting
 * the enhanced mono MP3 beside the original under the thread's uploads.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    enhanceCharacterVoiceRequestSchema,
    "Invalid character voice enhancement payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data, ["voiceCleanup"])
  if (media.response) return media.response
  media.enter()

  try {
    const enhanced = await enhanceCharacterVoice({
      abortSignal: request.signal,
      audioUrl: parsed.data.audioUrl,
      slot: parsed.data.slot,
      threadId: parsed.data.threadId,
    })
    return NextResponse.json(enhanced)
  } catch (error) {
    if (error instanceof VoiceUploadError) return jsonError(400, error.message)
    return handleRouteError(error, "Failed to enhance the character voice.")
  }
}
