import { NextResponse } from "next/server"

import {
  deleteGeneratedMediaFiles,
  deleteMediaRequestSchema,
  persistDataUriMedia,
  persistMediaRequestSchema,
  renameThreadMediaFolder,
  renameThreadMediaRequestSchema,
} from "@/lib/pipeline"

/** Run in the full Node.js runtime for local filesystem media operations. */
export const runtime = "nodejs"

/**
 * `POST /api/media`
 *
 * Persists a base64 `data:` URI (such as an uploaded user selfie or 16:9 scene still)
 * to `public/generated/<category>/` on the local filesystem and returns the public URL.
 */
export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    )
  }

  const parsed = persistMediaRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      {
        details: parsed.error.flatten(),
        error: "Invalid media persistence request payload.",
      },
      { status: 400 }
    )
  }

  try {
    const url = await persistDataUriMedia({
      category: parsed.data.category,
      dataUri: parsed.data.dataUri,
      prefix: parsed.data.prefix,
      threadId: parsed.data.threadId,
    })

    return NextResponse.json({ url })
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to persist media to local filesystem."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/**
 * `PATCH /api/media`
 *
 * Renames a thread's `public/generated/<threadId>/` folder when a legacy
 * thread is migrated to a readable `YYYY-MM-DD-HHmmss` identifier.
 */
export async function PATCH(request: Request): Promise<Response> {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    )
  }

  const parsed = renameThreadMediaRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      {
        details: parsed.error.flatten(),
        error: "Invalid thread media rename request payload.",
      },
      { status: 400 }
    )
  }

  try {
    const renamed = await renameThreadMediaFolder(
      parsed.data.fromThreadId,
      parsed.data.toThreadId
    )
    return NextResponse.json({ renamed })
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to rename thread media folder."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/**
 * `DELETE /api/media`
 *
 * Removes one or more `/generated/...` media files from the local filesystem
 * when a thread is deleted from the studio history.
 */
export async function DELETE(request: Request): Promise<Response> {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    )
  }

  const parsed = deleteMediaRequestSchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json(
      {
        details: parsed.error.flatten(),
        error: "Invalid media deletion request payload.",
      },
      { status: 400 }
    )
  }

  try {
    const deletedCount = await deleteGeneratedMediaFiles(parsed.data.urls)
    return NextResponse.json({ deletedCount })
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to delete media from local filesystem."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
