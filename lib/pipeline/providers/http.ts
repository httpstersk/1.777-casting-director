import { setTimeout as delay } from "node:timers/promises"

import { createDownload } from "ai"

import { MAX_VIDEO_DOWNLOAD_BYTES } from "../constants"
import { assertAllowedRemoteMediaUrl } from "../media-security"

/** Resolves after `ms`, or rejects with the abort reason as soon as `signal` aborts. */
export async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw signal.reason
  try {
    await delay(ms, undefined, { signal })
  } catch (error) {
    if (signal?.aborted) throw signal.reason
    throw error
  }
}

/** Size-capped downloader shared by every provider for finished media. */
export const downloadProviderMedia = createDownload({
  maxBytes: MAX_VIDEO_DOWNLOAD_BYTES,
})

/** Downloaded media plus its content type. */
export interface DownloadedMedia {
  bytes: Uint8Array
  mediaType: string
}

/**
 * Downloads a finished output. The URL comes from an authenticated provider
 * response, but it must still be HTTPS, and the API key is never sent to it.
 */
export async function downloadOutput(
  url: string,
  abortSignal?: AbortSignal
): Promise<DownloadedMedia> {
  assertAllowedRemoteMediaUrl(url)
  const parsed = new URL(url)
  const { data, mediaType } = await downloadProviderMedia({
    abortSignal,
    url: parsed,
  })
  return { bytes: data, mediaType: mediaType ?? "" }
}

const DATA_URI_PATTERN = /^data:([^;,]+)?((?:;[^;,=]+=[^;,]+)*)(;base64)?,(.*)$/s

/** Parsed `data:` URI. */
export interface ParsedDataUri {
  bytes: Uint8Array
  mediaType: string
}

/** Parses a `data:` URI, returning `undefined` for any other string. */
export function parseDataUri(value: string): ParsedDataUri | undefined {
  const match = DATA_URI_PATTERN.exec(value)
  if (!match) return undefined
  const [, mediaType = "application/octet-stream", , isBase64, payload = ""] =
    match
  const bytes = isBase64
    ? new Uint8Array(Buffer.from(payload, "base64"))
    : new Uint8Array(Buffer.from(decodeURIComponent(payload), "utf8"))
  return { bytes, mediaType }
}

/** File extension for a media type, for upload file names. */
export function extensionForMediaType(mediaType: string): string {
  if (mediaType.includes("jpeg")) return "jpg"
  if (mediaType.includes("png")) return "png"
  if (mediaType.includes("webp")) return "webp"
  if (mediaType.includes("mpeg")) return "mp3"
  if (mediaType.includes("wav")) return "wav"
  if (mediaType.includes("mp4")) return "mp4"
  return "bin"
}

/** Reads `{ error | detail | message }` JSON or plain text from a failed response. */
export async function readErrorMessage(
  response: Response,
  providerLabel: string
): Promise<string> {
  const text = await response.text()
  try {
    const parsed = JSON.parse(text) as {
      detail?: unknown
      error?: unknown
      message?: unknown
    }
    for (const candidate of [parsed.detail, parsed.error, parsed.message]) {
      if (typeof candidate === "string" && candidate) return candidate
      if (
        candidate &&
        typeof candidate === "object" &&
        typeof (candidate as { message?: unknown }).message === "string"
      ) {
        return (candidate as { message: string }).message
      }
    }
  } catch {
    // Not JSON; fall through to the raw text.
  }
  return (
    text.trim().slice(0, 300) ||
    response.statusText ||
    `${providerLabel} request failed (${response.status}).`
  )
}

/** Validates a provider endpoint path or job identifier before interpolating it into a URL. */
export function assertSafeProviderId(
  value: string | undefined,
  pattern: RegExp,
  errorMessage: string
): string {
  if (!value || !pattern.test(value)) {
    throw new Error(errorMessage)
  }
  return value
}

/** Fetches JSON from a provider API, surfacing structured provider error messages on failure. */
export async function requestJson<T>(
  url: string,
  options: RequestInit & { providerLabel: string }
): Promise<T> {
  const { providerLabel, ...init } = options
  const response = await fetch(url, init)
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, providerLabel))
  }
  return (await response.json()) as T
}

/**
 * Turns a provider's upload function into a `prepareInput` helper: `data:` URIs
 * are decoded and uploaded, while external URLs pass through unchanged.
 */
export function prepareUploadedInput(
  upload: (options: {
    abortSignal?: AbortSignal
    bytes: Uint8Array
    contentType: string
  }) => Promise<string>
): (value: string, abortSignal?: AbortSignal) => Promise<string> {
  return async (value, abortSignal) => {
    const parsed = parseDataUri(value)
    if (!parsed) return value
    return upload({
      abortSignal,
      bytes: parsed.bytes,
      contentType: parsed.mediaType,
    })
  }
}
