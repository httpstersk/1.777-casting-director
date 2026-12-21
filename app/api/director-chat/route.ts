import { guardMediaRequest } from "@/lib/api/media-provider-guard"
import { parseJsonBody } from "@/lib/api/route-helpers"
import { runDirectorChat } from "@/lib/pipeline/director-chat"
import type { DirectorChatStreamEvent } from "@/lib/pipeline/events"
import { directorChatRequestSchema } from "@/lib/pipeline/schemas"
import { createNdjsonResponse } from "@/lib/pipeline/stream"

/** Allow up to 5 minutes for one director reply, which may read the skill and write two full prompts. */
export const maxDuration = 300

/** Run in the full Node.js runtime for skill loading and reference image reads. */
export const runtime = "nodejs"

/**
 * `POST /api/director-chat`
 *
 * Streams NDJSON events (`chat.delta`, `chat.proposal`, `done`, `error`) as the
 * Epic Director answers the user about the finished drafts. The director may
 * propose a revision but never renders it; rendering goes through
 * `PUT /api/director-videos` after the user approves.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    directorChatRequestSchema,
    "Invalid director chat request payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data)
  if (media.response) return media.response
  media.enter()

  return createNdjsonResponse<DirectorChatStreamEvent>(
    request.signal,
    async (emit, signal) => {
      await runDirectorChat({
        abortSignal: signal,
        agentProvider: parsed.data.agentProvider,
        brief: parsed.data.brief,
        cameraReport: parsed.data.cameraReport,
        characterSheets: parsed.data.characterSheets,
        durationSeconds: parsed.data.durationSeconds,
        emit,
        frames: parsed.data.frames,
        messages: parsed.data.messages,
        takes: parsed.data.takes,
        videoModel: parsed.data.videoModel,
      })
      emit({ type: "done" })
    }
  )
}
