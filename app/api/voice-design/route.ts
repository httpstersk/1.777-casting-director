import { guardMediaRequest } from "@/lib/api/media-provider-guard"
import {
  handleRouteError,
  parseJsonBody,
  settledResultResponse,
} from "@/lib/api/route-helpers"
import { runVoiceDesignAgent } from "@/lib/pipeline/agents"
import { resolveCharacterLabel } from "@/lib/pipeline/constants"
import type { VoiceDesignStreamEvent } from "@/lib/pipeline/events"
import { retryVoiceOptionRequestSchema, voiceDesignRequestSchema } from "@/lib/pipeline/schemas"
import { createNdjsonResponse } from "@/lib/pipeline/stream"
import { generateVoiceOptionAudio } from "@/lib/pipeline/tools"

/** Allow up to 5 minutes for the Voice Designer agent + 3 parallel Seed Audio 1.5 clips. */
export const maxDuration = 300

/** Run in the full Node.js runtime for filesystem skill loading, ffmpeg, and audio persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/voice-design`
 *
 * Streams NDJSON events (`status`, `voice.plan`, `voice.option`, `done`, `error`)
 * as the Voice Designer agent inspects the character's image sheet, invents 3
 * contrasting person-driven voices, and synthesizes each via Seed Audio 1.5.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    voiceDesignRequestSchema,
    "Invalid voice design request payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data, ["voiceDesign"])
  if (media.response) return media.response
  media.enter()

  return createNdjsonResponse<VoiceDesignStreamEvent>(
    request.signal,
    async (emit, signal) => {
      await runVoiceDesignAgent({
        abortSignal: signal,
        agentProvider: parsed.data.agentProvider,
        directionNote: parsed.data.directionNote,
        emit,
        label: resolveCharacterLabel(parsed.data.slot, parsed.data.label),
        sheetImageUrl: parsed.data.sheetImageUrl,
        slot: parsed.data.slot,
        steeringNotes: parsed.data.steeringNotes,
        threadId: parsed.data.threadId,
        transformation: parsed.data.transformation,
        voiceAccent: parsed.data.voiceAccent,
        wardrobe: parsed.data.wardrobe,
      })
      emit({ type: "done" })
    }
  )
}

/**
 * `PUT /api/voice-design`
 *
 * Re-synthesizes a single voice audition option (`A`, `B`, or `C`) through
 * Seed Audio 1.5 without re-running the Voice Designer agent.
 */
export async function PUT(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    retryVoiceOptionRequestSchema,
    "Invalid voice option retry payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data, ["voiceDesign"])
  if (media.response) return media.response
  media.enter()

  try {
    const result = await generateVoiceOptionAudio({
      abortSignal: request.signal,
      option: parsed.data.option,
      slot: parsed.data.slot,
      threadId: parsed.data.threadId,
    })
    return settledResultResponse(result, "Voice audition synthesis failed.")
  } catch (error) {
    return handleRouteError(error, "Voice audition synthesis failed.")
  }
}
