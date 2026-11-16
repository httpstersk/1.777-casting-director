import { ALLOWED_REMOTE_MEDIA_HOST_SUFFIXES } from "./constants"

/** Major brands accepted for MP4 uploads (ISO base media, H.264/HEVC producers). */
const MP4_BRANDS = new Set([
  "avc1",
  "dash",
  "hvc1",
  "iso2",
  "iso4",
  "iso5",
  "iso6",
  "isom",
  "mp41",
  "mp42",
  "mmp4",
  "M4V ",
  "qt  ",
])

/**
 * Throws when `url` is not an `https:` URL whose hostname matches or ends
 * with one of {@link ALLOWED_REMOTE_MEDIA_HOST_SUFFIXES}.
 *
 * Guards every remote media reference (burst clip URLs, resolved reference
 * images) against SSRF: without this check, a crafted `http(s)` URL would be
 * fetched directly by ffmpeg or forwarded as-is to the fal/OpenAI providers.
 *
 * @param url - Candidate remote media URL.
 * @throws When the URL is not `https:` or its host is not allowlisted.
 */
export function assertAllowedRemoteMediaUrl(url: string): void {
  if (!isAllowedRemoteMediaUrl(url)) {
    throw new Error(`Remote media host is not allowlisted: ${url}`)
  }
}

/**
 * Detects a persisted-media file's extension from its leading magic bytes,
 * independent of any client-declared MIME type.
 *
 * @param bytes - Decoded file bytes.
 * @returns The detected extension, or `null` when no known signature matches.
 */
export function detectExtensionFromBytes(
  bytes: Uint8Array
): "jpg" | "mp4" | "png" | "webp" | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "jpg"
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png"
  }
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    return "webp"
  }
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 4, 4) === "ftyp" &&
    MP4_BRANDS.has(readAscii(bytes, 8, 4))
  ) {
    return "mp4"
  }
  return null
}

/** Audio containers accepted for character voice uploads. */
export type AudioContainer = "m4a" | "mp3" | "wav"

/** Major brands accepted for M4A uploads. */
const M4A_BRANDS = new Set(["M4A ", "M4B ", "mp42", "isom", "iso2"])

/**
 * Detects an uploaded audio file's container from its leading bytes,
 * independent of any client-declared MIME type or filename.
 *
 * @param bytes - Decoded file bytes.
 * @returns The detected container, or `null` when no known signature matches.
 */
export function detectAudioContainer(bytes: Uint8Array): AudioContainer | null {
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WAVE"
  ) {
    return "wav"
  }
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 4, 4) === "ftyp" &&
    M4A_BRANDS.has(readAscii(bytes, 8, 4))
  ) {
    return "m4a"
  }
  if (bytes.length >= 3 && readAscii(bytes, 0, 3) === "ID3") return "mp3"
  // Bare MPEG audio frame: 11 sync bits, then a non-reserved layer.
  if (
    bytes.length >= 2 &&
    bytes[0] === 0xff &&
    (bytes[1] & 0xe0) === 0xe0 &&
    (bytes[1] & 0x06) !== 0
  ) {
    return "mp3"
  }
  return null
}

/**
 * Returns true when `url` is an `https:` URL whose hostname matches or ends
 * with one of {@link ALLOWED_REMOTE_MEDIA_HOST_SUFFIXES}.
 *
 * @param url - Candidate remote media URL.
 * @returns True when the URL may be fetched or forwarded to a provider.
 */
export function isAllowedRemoteMediaUrl(url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.protocol !== "https:") return false

  const hostname = parsed.hostname.toLowerCase()
  return ALLOWED_REMOTE_MEDIA_HOST_SUFFIXES.some(
    (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`)
  )
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + length))
}
