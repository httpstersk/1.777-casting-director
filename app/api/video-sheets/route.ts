import { guardMediaRequest } from "@/lib/api/media-provider-guard"
import {
  handleRouteError,
  parseJsonBody,
  settledResultResponse,
} from "@/lib/api/route-helpers"
import { runVideoSheetDirectorAgent } from "@/lib/pipeline/agents"
import { CHARACTER_VOICE_MAX_SECONDS, resolveCharacterLabel } from "@/lib/pipeline/constants"
import type { VideoSheetStreamEvent } from "@/lib/pipeline/events"
import { resolveMediaToDataUri } from "@/lib/pipeline/media-storage"
import { regenerateVideoSheetRequestSchema, videoSheetRequestSchema } from "@/lib/pipeline/schemas"
import { createNdjsonResponse } from "@/lib/pipeline/stream"
import { generateVideoSheetClip } from "@/lib/pipeline/tools"
import { readVoiceDataUri } from "@/lib/pipeline/voice-audio"

/** Allow up to 8 minutes for the Video Sheet Director agent + fal video render. */
export const maxDuration = 480

/** Run in the full Node.js runtime for filesystem skill loading, ffmpeg, and video persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/video-sheets`
 *
 * Streams NDJSON events (`status`, `videoSheet.plan`, `videoSheet.result`, `done`, `error`)
 * as the Video Sheet Director writes a 10-second split-screen screen-test prompt
 * (left: talking close-up + right: simultaneous silent full-body turnaround & signature move)
 * and renders it with the character's voice built in.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    videoSheetRequestSchema,
    "Invalid video sheet request payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data)
  if (media.response) return media.response
  media.enter()

  return createNdjsonResponse<VideoSheetStreamEvent>(
    request.signal,
    async (emit, signal) => {
      await runVideoSheetDirectorAgent({
        abortSignal: signal,
        agentProvider: parsed.data.agentProvider,
        durationSeconds: parsed.data.durationSeconds,
        emit,
        label: resolveCharacterLabel(parsed.data.slot, parsed.data.label),
        resolution: parsed.data.resolution,
        sheetImageUrl: parsed.data.sheetImageUrl,
        signatureNotes: parsed.data.signatureNotes,
        slot: parsed.data.slot,
        steeringNotes: parsed.data.steeringNotes,
        threadId: parsed.data.threadId,
        transformation: parsed.data.transformation,
        videoModel: parsed.data.videoModel,
        voiceAccent: parsed.data.voiceAccent,
        voiceAudioUrl: parsed.data.voiceAudioUrl,
        voicePersonaDescription: parsed.data.voicePersonaDescription,
        voicePersonaTitle: parsed.data.voicePersonaTitle,
        voiceSampleLine: parsed.data.voiceSampleLine,
        wardrobe: parsed.data.wardrobe,
      })
      emit({ type: "done" })
    }
  )
}

/**
 * `PUT /api/video-sheets`
 *
 * Re-renders a Character Video Sheet from its stored prompt without re-running
 * the Video Sheet Director agent.
 */
export async function PUT(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    regenerateVideoSheetRequestSchema,
    "Invalid video sheet regeneration payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data)
  if (media.response) return media.response
  media.enter()

  try {
    const [sheetDataUri, voiceDataUri] = await Promise.all([
      resolveMediaToDataUri(parsed.data.sheetImageUrl),
      readVoiceDataUri(parsed.data.voiceAudioUrl, CHARACTER_VOICE_MAX_SECONDS),
    ])

    const result = await generateVideoSheetClip({
      abortSignal: request.signal,
      durationSeconds: parsed.data.durationSeconds,
      label: resolveCharacterLabel(parsed.data.slot, parsed.data.label),
      resolution: parsed.data.resolution,
      sheetDataUri,
      slot: parsed.data.slot,
      threadId: parsed.data.threadId,
      videoModel: parsed.data.videoModel,
      videoSheet: parsed.data.videoSheet,
      voiceAccent: parsed.data.voiceAccent,
      voiceDataUri,
    })
    return settledResultResponse(result, "Video sheet generation failed.")
  } catch (error) {
    return handleRouteError(error, "Video sheet regeneration failed.")
  }
}
