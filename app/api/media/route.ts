import { NextResponse } from "next/server"

import { handleRouteError, parseJsonBody } from "@/lib/api/route-helpers"
import { deleteGeneratedMediaFiles, persistDataUriMedia, renameThreadMediaFolder } from "@/lib/pipeline/media-storage"
import { deleteMediaRequestSchema, persistMediaRequestSchema, renameThreadMediaRequestSchema } from "@/lib/pipeline/schemas"

/** Run in the full Node.js runtime for local filesystem media operations. */
export const runtime = "nodejs"

/**
 * `POST /api/media`
 *
 * Persists a base64 `data:` URI (such as an uploaded user selfie or 16:9 scene still)
 * to `public/generated/<category>/` on the local filesystem and returns the public URL.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    persistMediaRequestSchema,
    "Invalid media persistence request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const url = await persistDataUriMedia({
      category: parsed.data.category,
      dataUri: parsed.data.dataUri,
      prefix: parsed.data.prefix,
      threadId: parsed.data.threadId,
    })

    return NextResponse.json({ url })
  } catch (error) {
    return handleRouteError(
      error,
      "Failed to persist media to local filesystem."
    )
  }
}

/**
 * `PATCH /api/media`
 *
 * Renames a thread's `public/generated/<threadId>/` folder when a legacy
 * thread is migrated to a readable `YYYY-MM-DD-HHmmss` identifier.
 */
export async function PATCH(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    renameThreadMediaRequestSchema,
    "Invalid thread media rename request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const renamed = await renameThreadMediaFolder(
      parsed.data.fromThreadId,
      parsed.data.toThreadId
    )
    return NextResponse.json({ renamed })
  } catch (error) {
    return handleRouteError(error, "Failed to rename thread media folder.")
  }
}

/**
 * `DELETE /api/media`
 *
 * Removes one or more `/generated/...` media files from the local filesystem
 * when a thread is deleted from the studio history.
 */
export async function DELETE(request: Request): Promise<Response> {
  const parsed = await parseJsonBody(
    request,
    deleteMediaRequestSchema,
    "Invalid media deletion request payload."
  )
  if (parsed.response) return parsed.response

  try {
    const deletedCount = await deleteGeneratedMediaFiles(parsed.data.urls)
    return NextResponse.json({ deletedCount })
  } catch (error) {
    return handleRouteError(
      error,
      "Failed to delete media from local filesystem."
    )
  }
}
