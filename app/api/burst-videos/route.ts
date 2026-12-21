import { guardMediaRequest } from "@/lib/api/media-provider-guard"
import {
  handleRouteError,
  parseJsonBody,
  settledResultResponse,
} from "@/lib/api/route-helpers"
import { runBurstShootingDirectorAgent } from "@/lib/pipeline/agents"
import { resolveBurstReferenceImages } from "@/lib/pipeline/burst-references"
import {
  isSceneDigestBurst,
  resolveCharacterLabel,
} from "@/lib/pipeline/constants"
import type { BurstStreamEvent } from "@/lib/pipeline/events"
import { selectSceneDigestReferences } from "@/lib/pipeline/scene-digest"
import { burstVideosRequestSchema, regenerateBurstVideoRequestSchema } from "@/lib/pipeline/schemas"
import { createNdjsonResponse } from "@/lib/pipeline/stream"
import { generateBurstClip } from "@/lib/pipeline/tools"

/** Allow up to 10 minutes for the Burst Shooting Director agent + 6 burst videos. */
export const maxDuration = 600

/** Run in the full Node.js runtime for filesystem skill loading and video persistence. */
export const runtime = "nodejs"

/**
 * `POST /api/burst-videos`
 *
 * Streams NDJSON events (`status`, `burst.plan`, `burst.video`, `done`, `error`)
 * as the Burst Shooting Director agent stages and generates the requested 5-second
 * burst videos (`A`–`F`).
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    burstVideosRequestSchema,
    "Invalid burst videos request payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data)
  if (media.response) return media.response
  media.enter()

  return createNdjsonResponse<BurstStreamEvent>(
    request.signal,
    async (emit, signal) => {
      await runBurstShootingDirectorAgent({
        abortSignal: signal,
        agentProvider: parsed.data.agentProvider,
        burstIds: parsed.data.burstIds,
        cameraLookLine: parsed.data.cameraLookLine,
        characterSheets: parsed.data.characterSheets,
        emit,
        previzImage: parsed.data.previzImage,
        propSheets: parsed.data.propSheets ?? [],
        resolution: parsed.data.resolution,
        sceneBrief: parsed.data.sceneBrief,
        sceneDirectorNotes: parsed.data.sceneDirectorNotes,
        sceneStillDataUri: parsed.data.sceneStillDataUri,
        sceneStillDataUris: parsed.data.sceneStillDataUris,
        sceneStyleBlend: parsed.data.sceneStyleBlend,
        threadId: parsed.data.threadId,
        videoModel: parsed.data.videoModel,
      })
      emit({ type: "done" })
    }
  )
}

/**
 * `PUT /api/burst-videos`
 *
 * Regenerates a single 5-second burst clip from its stored
 * specification without re-running the Burst Shooting Director agent.
 */
export async function PUT(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    regenerateBurstVideoRequestSchema,
    "Invalid burst clip regeneration payload."
  )
  if (parsed.response) return parsed.response

  const media = guardMediaRequest(parsed.data)
  if (media.response) return media.response
  media.enter()

  try {
    const resolved = await resolveBurstReferenceImages({
      characterSheets: parsed.data.characterSheets,
      previzImage: parsed.data.previzImage,
      propSheets: parsed.data.propSheets,
      sceneStillDataUri: parsed.data.sceneStillDataUri,
      sceneStillDataUris: parsed.data.sceneStillDataUris,
    })

    const isDigest = isSceneDigestBurst(parsed.data.burst.burstId)
    const digestRefs = isDigest
      ? selectSceneDigestReferences({
          characterSheets: parsed.data.characterSheets.map((sheet, index) => ({
            dataUri: resolved.sheetDataUris[index]!,
            label: resolveCharacterLabel(sheet.variantNumber, sheet.label),
          })),
          propSheets: (parsed.data.propSheets ?? []).map((prop, index) => ({
            dataUri: resolved.propDataUris[index]!,
            label: prop.label,
          })),
          sceneImages: resolved.sceneStillDataUris.map((dataUri) => ({
            dataUri,
          })),
        })
      : null

    const result = await generateBurstClip({
      abortSignal: request.signal,
      burst: parsed.data.burst,
      ...(digestRefs
        ? {
            characterImageIndices: digestRefs.characterImageIndices,
            orderedReferenceImages: digestRefs.orderedReferenceImages,
            sceneImageCount: resolved.sceneStillDataUris.length,
            startImageIndex: digestRefs.startImageIndex,
          }
        : {
            characterSheetCount: parsed.data.characterSheets.length,
            orderedReferenceImages: resolved.orderedReferenceImages,
            sceneImageCount: resolved.sceneStillDataUris.length,
          }),
      resolution: parsed.data.resolution,
      threadId: parsed.data.threadId,
      videoModel: parsed.data.videoModel,
    })

    return settledResultResponse(result, "Burst video generation failed.")
  } catch (error) {
    return handleRouteError(error, "Burst video regeneration failed.")
  }
}
