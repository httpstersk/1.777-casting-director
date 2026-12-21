import { guardMediaRequest } from "@/lib/api/media-provider-guard"
import {
  handleRouteError,
  parseJsonBody,
  settledResultResponse,
} from "@/lib/api/route-helpers"
import { runEpicDirectorAgent } from "@/lib/pipeline/agents"
import { resolveVideoModelOption } from "@/lib/pipeline/constants"
import { resolveDirectorReferences } from "@/lib/pipeline/director-references"
import type { DirectorStreamEvent } from "@/lib/pipeline/events"
import { directorVideosRequestSchema, regenerateDirectorVideoRequestSchema } from "@/lib/pipeline/schemas"
import { createNdjsonResponse } from "@/lib/pipeline/stream"
import { generateDirectorClip } from "@/lib/pipeline/tools"

/** Allow up to 10 minutes for the Epic Director agent + 2 parallel directed videos. */
export const maxDuration = 600

/** Run in the full Node.js runtime for filesystem skill loading and video persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/director-videos`
 *
 * Streams NDJSON events (`status`, `director.plan`, `director.video`, `done`, `error`)
 * as the Epic Director agent writes a continuous shot and a multi-shot cut and renders each as a
 * video on the selected model from the character sheets and selected stills.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    directorVideosRequestSchema,
    "Invalid director videos request payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data)
  if (media.response) return media.response
  media.enter()

  return createNdjsonResponse<DirectorStreamEvent>(
    request.signal,
    async (emit, signal) => {
      await runEpicDirectorAgent({
        abortSignal: signal,
        agentProvider: parsed.data.agentProvider,
        brief: parsed.data.brief,
        cameraReport: parsed.data.cameraReport,
        characterSheets: parsed.data.characterSheets,
        directorTechnique: parsed.data.directorTechnique,
        durationSeconds: parsed.data.durationSeconds,
        emit,
        frames: parsed.data.frames,
        promptsOnly: parsed.data.promptsOnly,
        shotList: parsed.data.shotList?.map((shot, index) => ({
          ...shot,
          id: `shot-${index + 1}`,
          referenceImage: shot.referenceImage,
        })),
        threadId: parsed.data.threadId,
        videoModel: parsed.data.videoModel,
      })
      emit({ type: "done" })
    }
  )
}

/**
 * `PUT /api/director-videos`
 *
 * Regenerates a single Director clip from its stored variation prompt
 * without re-running the Epic Director agent.
 */
export async function PUT(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    regenerateDirectorVideoRequestSchema,
    "Invalid director draft regeneration payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data)
  if (media.response) return media.response
  media.enter()

  try {
    const modelOption = resolveVideoModelOption(parsed.data.videoModel)
    const references = await resolveDirectorReferences({
      abortSignal: request.signal,
      characterSheets: parsed.data.characterSheets,
      frames: parsed.data.frames,
      maxCombinedVideoSeconds: modelOption.falSchema.maxCombinedVideoSeconds,
      skipVideoUpload:
        Boolean(parsed.data.promptsOnly) ||
        !modelOption.supportsVideoReferences,
    })

    const result = await generateDirectorClip({
      abortSignal: request.signal,
      durationSeconds: parsed.data.durationSeconds,
      promptsOnly: parsed.data.promptsOnly,
      references,
      threadId: parsed.data.threadId,
      video: parsed.data.video,
      videoModel: parsed.data.videoModel,
    })

    return settledResultResponse(result, "Director draft generation failed.")
  } catch (error) {
    return handleRouteError(error, "Director draft regeneration failed.")
  }
}
