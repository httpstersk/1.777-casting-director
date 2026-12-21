import { open } from "node:fs/promises"
import { extname } from "node:path"
import { Readable } from "node:stream"

import { MEDIA_MIME_BY_EXTENSION } from "@/lib/pipeline/constants"
import { resolveSafeGeneratedFilePathAsync } from "@/lib/pipeline/media-storage"

export const runtime = "nodejs"

const contentTypes: Readonly<Record<string, string>> = {
  ...MEDIA_MIME_BY_EXTENSION,
  json: "application/json",
  txt: "text/plain; charset=utf-8",
}

function readRange(header: string | null, size: number) {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/)
  if (!match) return undefined

  const [, first, last] = match
  if (!first && !last) return undefined
  const start = first ? Number(first) : Math.max(0, size - Number(last))
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1
  return start <= end ? { start, end } : null
}

/** Serves media created after Next's production server indexed the public folder. */
async function serveMedia(
  request: Request,
  { params }: { params: Promise<{ mediaPath: string[] }> }
): Promise<Response> {
  const { mediaPath } = await params
  const url = `/generated/${mediaPath.join("/")}`
  const extension = extname(url).slice(1).toLowerCase()
  if (!Object.hasOwn(contentTypes, extension))
    return new Response(null, { status: 404 })

  let file
  try {
    file = await open(await resolveSafeGeneratedFilePathAsync(url), "r")
  } catch {
    return new Response(null, { status: 404 })
  }

  const info = await file.stat().catch(() => null)
  if (!info?.isFile()) {
    await file.close()
    return new Response(null, { status: 404 })
  }

  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Type": contentTypes[extension],
  })
  const range = readRange(request.headers.get("range"), info.size)
  if (range === null) {
    await file.close()
    headers.set("Content-Range", `bytes */${info.size}`)
    return new Response(null, { headers, status: 416 })
  }

  const status = range ? 206 : 200
  headers.set(
    "Content-Length",
    String(range ? range.end - range.start + 1 : info.size)
  )
  if (range)
    headers.set(
      "Content-Range",
      `bytes ${range.start}-${range.end}/${info.size}`
    )
  if (request.method === "HEAD") {
    await file.close()
    return new Response(null, { headers, status })
  }

  const body = Readable.toWeb(
    file.createReadStream(range)
  ) as ReadableStream<Uint8Array>
  return new Response(body, { headers, status })
}

export { serveMedia as GET, serveMedia as HEAD }
