import { getFalApiKey, readFalQueueErrorMessage } from "./fal-client"
import { assertAllowedRemoteMediaUrl } from "./media-security"

const FAL_STORAGE_INITIATE_URL =
  "https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3"

interface FalStorageInitiateResponse {
  file_url?: string
  upload_url?: string
}

/** Options for {@link uploadMediaToFalStorage}. */
export interface UploadMediaToFalStorageOptions {
  /** Optional abort signal to cancel the upload. */
  abortSignal?: AbortSignal
  /** Raw media bytes (e.g. MP4 video sheet). */
  bytes: Uint8Array
  /** MIME type declared to fal CDN storage (e.g. `"video/mp4"`). */
  contentType: string
  /** Filename passed to fal CDN storage (e.g. `"video-sheet-01.mp4"`). */
  fileName: string
}

/**
 * Uploads raw binary media to fal.ai's CDN v3 storage using the documented
 * two-step signed upload (`rest.fal.ai/storage/upload/initiate` -> `PUT upload_url`)
 * and returns the allowlisted remote `file_url`.
 *
 * Used for passing local MP4 video sheets as `video_urls` / `reference_video_urls`
 * to downstream video models without bloating JSON request bodies with base64 video.
 */
export async function uploadMediaToFalStorage(
  options: UploadMediaToFalStorageOptions
): Promise<string> {
  const { abortSignal, bytes, contentType, fileName } = options
  const authorization = { Authorization: `Key ${getFalApiKey()}` }

  const initResponse = await fetch(FAL_STORAGE_INITIATE_URL, {
    body: JSON.stringify({
      content_type: contentType,
      file_name: fileName,
    }),
    headers: {
      ...authorization,
      "Content-Type": "application/json",
    },
    method: "POST",
    signal: abortSignal,
  })
  if (!initResponse.ok) {
    throw new Error(await readFalQueueErrorMessage(initResponse))
  }

  const initiated = (await initResponse.json()) as FalStorageInitiateResponse
  const uploadUrl = initiated.upload_url
  const fileUrl = initiated.file_url
  if (!uploadUrl || !fileUrl) {
    throw new Error("fal.ai storage did not return an upload URL.")
  }

  const parsedUploadUrl = new URL(uploadUrl)
  if (parsedUploadUrl.protocol !== "https:") {
    throw new Error("fal.ai storage returned a non-HTTPS upload URL.")
  }
  assertAllowedRemoteMediaUrl(fileUrl)

  const body = new Uint8Array(bytes)
  const putResponse = await fetch(uploadUrl, {
    body,
    headers: { "Content-Type": contentType },
    method: "PUT",
    signal: abortSignal,
  })
  if (!putResponse.ok) {
    throw new Error(
      `Failed to upload video sheet to fal storage (${putResponse.status}).`
    )
  }

  return fileUrl
}
