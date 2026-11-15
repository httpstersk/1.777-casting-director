import { generateImage } from "ai"

import {
  MediaCategory,
  WORLD_EDIT_IMAGE_HEIGHT,
  WORLD_EDIT_IMAGE_WIDTH,
} from "../constants"
import { createRecordingFalClient } from "../fal-client"
import { persistGeneratedMedia, resolveMediaToDataUri } from "../media-storage"
import { buildWorldStillEditPrompt } from "../prompts"
import { buildReferenceImageRequest } from "../tools"
import type { ImageModelId } from "../constants"

/** Options for {@link editWorldStill}. */
export interface EditWorldStillOptions {
  abortSignal?: AbortSignal
  brief: string
  imageModel?: ImageModelId
  sceneStillUrl: string
  threadId?: string
}

/**
 * Paints the objects named in the scene brief into the scene still with the
 * selected image model, so the world built from it contains them. Saves the
 * result under `08-world/` and returns its local URL.
 */
export async function editWorldStill(
  options: EditWorldStillOptions
): Promise<string> {
  const { abortSignal } = options
  const stillDataUri = await resolveMediaToDataUri(options.sceneStillUrl)
  const fal = createRecordingFalClient()
  const request = buildReferenceImageRequest({
    imageHeight: WORLD_EDIT_IMAGE_HEIGHT,
    imageModel: options.imageModel,
    imageWidth: WORLD_EDIT_IMAGE_WIDTH,
    outputFormat: "png",
  })
  const { image } = await generateImage({
    abortSignal,
    maxRetries: 0,
    model: fal.client.image(request.modelId),
    prompt: {
      images: [stillDataUri],
      text: buildWorldStillEditPrompt(options.brief),
    },
    providerOptions: request.providerOptions,
  })

  return persistGeneratedMedia({
    bytes: image.uint8Array,
    category: MediaCategory.World,
    extension: image.mediaType === "image/jpeg" ? "jpg" : "png",
    falPayload: fal.getRequestPayload(),
    mediaType: image.mediaType || "image/png",
    prefix: "world-still",
    threadId: options.threadId,
  })
}
