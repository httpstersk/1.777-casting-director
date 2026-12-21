import { realpathSync } from "node:fs"
import {
  mkdir,
  readFile,
  realpath,
  rename,
  rmdir,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises"
import path from "node:path"

import { slugify } from "@/lib/utils"

import {
  CATEGORY_SUBDIRECTORY_MAP,
  DEFAULT_MEDIA_CATEGORY,
  type GeneratedMediaCategory,
  type GeneratedMediaExtension,
  MAX_PERSISTED_MEDIA_BYTES,
  MAX_UPLOAD_BYTES,
  MEDIA_MIME_BY_EXTENSION,
} from "./constants"
import {
  assertAllowedRemoteMediaUrl,
  detectExtensionFromBytes,
} from "./media-security"

const PUBLIC_GENERATED_ROOT = path.join(process.cwd(), "public", "generated")

/** Extensions of the files {@link writeRequestRecord} writes next to the media. */
const FAL_REQUEST_SIDECAR_EXTENSIONS = ["json", "txt"] as const

/** Options for persisting a base64 `data:` URI to `public/generated/`. */
export interface PersistDataUriMediaOptions {
  /** Subdirectory under `public/generated/<threadId>/`. Defaults to `"01-uploads"`. */
  category?: GeneratedMediaCategory
  /** Base64 `data:` URI or existing `/generated/...` path. */
  dataUri: string
  /** Descriptive filename prefix. */
  prefix: string
  /** Optional thread identifier (e.g. `YYYY-MM-DD-HHmmss`) for folder scoping. */
  threadId?: string
}

/** Options for persisting generated binary media to `public/generated/`. */
export interface PersistGeneratedMediaOptions {
  /** Raw binary contents of the generated image or video. */
  bytes: Uint8Array
  /** Subdirectory under `public/generated/<threadId>/`. */
  category: GeneratedMediaCategory
  /** File extension without a leading dot. */
  extension: GeneratedMediaExtension
  /**
   * JSON payload sent to fal to generate this media. When set, it is written
   * next to the media as `<name>.json`, and its `prompt` (if any) as `<name>.txt`.
   */
  requestPayload?: unknown
  /** Descriptive filename prefix. */
  mediaType?: string
  /** Descriptive filename prefix. */
  prefix: string
  /** Optional thread identifier (e.g. `YYYY-MM-DD-HHmmss`) for folder scoping. */
  threadId?: string
}

/**
 * Throws when `resolvedPath` escapes `public/generated/`, or (unless
 * `allowRoot`) when it resolves to the root itself.
 *
 * Centralizes the path-traversal guard shared by every function that
 * resolves a public `/generated/...` reference to an absolute filesystem path.
 */
function assertInsideGeneratedRoot(
  resolvedPath: string,
  allowRoot: boolean
): void {
  const relativeFromRoot = path.relative(PUBLIC_GENERATED_ROOT, resolvedPath)
  const escapesRoot =
    relativeFromRoot === ".." ||
    relativeFromRoot.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativeFromRoot)

  if (escapesRoot || (relativeFromRoot === "" && !allowRoot)) {
    throw new Error("Invalid generated media path traversal attempt.")
  }
}

function replaceExtension(filePath: string, extension: string): string {
  const parsed = path.parse(filePath)
  return path.join(
    /* turbopackIgnore: true */ parsed.dir,
    `${parsed.name}.${extension}`
  )
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await stat(targetPath)
    return true
  } catch {
    return false
  }
}

/**
 * Resolves a category string to its numbered subdirectory name
 * (e.g. `"uploads"` -> `"01-uploads"`, `"sheets"` -> `"03-sheets"`).
 */
export function resolveCategorySubdirectory(
  category: GeneratedMediaCategory
): string {
  const normalized = category.toLowerCase().trim()
  if (/^\d{2}-/.test(normalized)) {
    return slugify(normalized, DEFAULT_MEDIA_CATEGORY)
  }
  return (
    CATEGORY_SUBDIRECTORY_MAP[normalized] ??
    slugify(normalized, DEFAULT_MEDIA_CATEGORY)
  )
}

function resolveSafeThreadDirectory(threadId: string): string {
  const safeThreadId = slugify(threadId, "")
  if (!safeThreadId) {
    throw new Error(`Invalid thread identifier: ${threadId}`)
  }

  const resolvedPath = path.resolve(
    /* turbopackIgnore: true */ PUBLIC_GENERATED_ROOT,
    safeThreadId
  )
  assertInsideGeneratedRoot(resolvedPath, false)
  return resolvedPath
}

/**
 * Resolves a public `/generated/...` URL to its absolute path on disk,
 * rejecting path traversal outside `public/generated/`.
 */
export function resolveSafeGeneratedFilePath(publicUrl: string): string {
  if (!publicUrl.startsWith("/generated/")) {
    throw new Error(`Unsupported media reference path: ${publicUrl}`)
  }

  const relativePath = publicUrl.replace(/^\/generated\//, "")
  const resolvedPath = path.resolve(
    /* turbopackIgnore: true */ PUBLIC_GENERATED_ROOT,
    relativePath
  )
  assertInsideGeneratedRoot(resolvedPath, false)
  assertRealPathInsideGeneratedRoot(resolvedPath)
  return resolvedPath
}

let cachedRealGeneratedRoot: string | null = null

function getRealPath(filePath: string): string | null {
  try {
    return realpathSync(filePath)
  } catch {
    return null
  }
}

function getRealGeneratedRootSync(): string | null {
  if (cachedRealGeneratedRoot !== null) return cachedRealGeneratedRoot
  const resolved = getRealPath(PUBLIC_GENERATED_ROOT)
  if (resolved !== null) cachedRealGeneratedRoot = resolved
  return resolved
}

async function getRealGeneratedRootAsync(): Promise<string | null> {
  if (cachedRealGeneratedRoot !== null) return cachedRealGeneratedRoot
  try {
    const resolved = await realpath(PUBLIC_GENERATED_ROOT)
    cachedRealGeneratedRoot = resolved
    return resolved
  } catch {
    return null
  }
}

function assertRealPathInsideRoot(realPath: string, realRoot: string): void {
  const relative = path.relative(realRoot, realPath)
  if (
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error("Invalid generated media path traversal attempt.")
  }
}

/**
 * Rejects a path whose real location (after following symlinks) leaves
 * `public/generated/`. A path that does not exist yet has nothing to follow.
 */
function assertRealPathInsideGeneratedRoot(resolvedPath: string): void {
  const realPath = getRealPath(resolvedPath)
  if (realPath === null) return
  const realRoot = getRealGeneratedRootSync()
  if (realRoot === null) return
  assertRealPathInsideRoot(realPath, realRoot)
}

/** Async version of {@link resolveSafeGeneratedFilePath} for non-blocking media serving. */
export async function resolveSafeGeneratedFilePathAsync(
  publicUrl: string
): Promise<string> {
  if (!publicUrl.startsWith("/generated/")) {
    throw new Error(`Expected a /generated/... URL, received "${publicUrl}".`)
  }
  const relativePath = publicUrl.replace(/^\/generated\//, "")
  const resolvedPath = path.resolve(
    /* turbopackIgnore: true */ PUBLIC_GENERATED_ROOT,
    relativePath
  )
  assertInsideGeneratedRoot(resolvedPath, false)
  const realPath = await realpath(resolvedPath).catch(() => null)
  if (realPath !== null) {
    const realRoot = await getRealGeneratedRootAsync()
    if (realRoot !== null) assertRealPathInsideRoot(realPath, realRoot)
  }
  return resolvedPath
}

/**
 * Renames a thread's media folder `public/generated/<fromThreadId>/` to
 * `public/generated/<toThreadId>/`. No-op when the source folder does not exist.
 *
 * @throws When the target folder already exists.
 * @returns True if a folder was renamed on disk.
 */
export async function renameThreadMediaFolder(
  fromThreadId: string,
  toThreadId: string
): Promise<boolean> {
  const fromPath = resolveSafeThreadDirectory(fromThreadId)
  const toPath = resolveSafeThreadDirectory(toThreadId)

  if (fromPath === toPath) return false
  if (!(await pathExists(fromPath))) return false
  if (await pathExists(toPath)) {
    throw new Error(
      `Target media folder already exists for thread ${toThreadId}.`
    )
  }

  await rename(fromPath, toPath)
  return true
}

function inferExtensionFromMimeType(mimeType: string): GeneratedMediaExtension {
  const normalized = mimeType.toLowerCase().trim()
  const match = (
    Object.entries(MEDIA_MIME_BY_EXTENSION) as [
      GeneratedMediaExtension,
      string,
    ][]
  ).find(([, mime]) => mime === normalized)
  return match ? match[0] : "jpg"
}

async function removeEmptyParents(directory: string): Promise<void> {
  if (
    directory === PUBLIC_GENERATED_ROOT ||
    !directory.startsWith(PUBLIC_GENERATED_ROOT)
  )
    return

  try {
    await rmdir(directory)
  } catch {
    return
  }
  await removeEmptyParents(path.dirname(directory))
}

async function deleteGeneratedMediaFile(url: string): Promise<boolean> {
  try {
    const resolvedPath = resolveSafeGeneratedFilePath(url)
    await unlink(resolvedPath)

    await Promise.allSettled(
      FAL_REQUEST_SIDECAR_EXTENSIONS.map((extension) =>
        unlink(replaceExtension(resolvedPath, extension))
      )
    )
    await removeEmptyParents(path.dirname(resolvedPath))
    return true
  } catch {
    // Missing files or already-cleaned paths do not count as deletions.
    return false
  }
}

/**
 * Deletes one or more persisted `/generated/...` media files from the local filesystem.
 * Ignores files that have already been removed.
 *
 * @param urls - Array of public `/generated/...` URLs associated with a thread.
 * @returns Count of files removed from disk.
 */
export async function deleteGeneratedMediaFiles(
  urls: readonly string[]
): Promise<number> {
  const uniqueUrls = new Set(
    urls.filter(
      (url) => typeof url === "string" && url.startsWith("/generated/")
    )
  )
  const deleted = await Promise.all(
    Array.from(uniqueUrls, deleteGeneratedMediaFile)
  )
  return deleted.filter(Boolean).length
}

/**
 * Persists a base64 `data:` URI (such as an uploaded selfie or scene visual still)
 * to `public/generated/<threadId>/<subfolder>/` on the local filesystem and returns its
 * public `/generated/...` path.
 *
 * Rejects payloads over {@link MAX_UPLOAD_BYTES} and payloads whose decoded
 * magic bytes do not match a known image signature, regardless of the
 * client-declared MIME type.
 *
 * @param options - Data URI, target category folder, filename prefix, and optional threadId.
 * @returns Public path (`/generated/...`).
 */
export async function persistDataUriMedia(
  options: PersistDataUriMediaOptions
): Promise<string> {
  const {
    category = DEFAULT_MEDIA_CATEGORY,
    dataUri,
    prefix,
    threadId,
  } = options

  if (dataUri.startsWith("/generated/")) {
    return dataUri
  }

  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(dataUri)
  if (!match) {
    throw new Error("Invalid base64 data URI provided for local media storage.")
  }

  const mimeType = match[1] ?? "image/jpeg"
  const base64Payload = match[2] ?? ""
  const bytes = new Uint8Array(Buffer.from(base64Payload, "base64"))

  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new Error(
      `Uploaded file exceeds the ${MAX_UPLOAD_BYTES} byte size limit.`
    )
  }

  const declaredExtension = inferExtensionFromMimeType(mimeType)
  const detectedExtension = detectExtensionFromBytes(bytes)
  if (!detectedExtension || detectedExtension !== declaredExtension) {
    throw new Error(
      "Uploaded file content does not match its declared media type."
    )
  }

  return persistGeneratedMedia({
    bytes,
    category,
    extension: declaredExtension,
    mediaType: mimeType,
    prefix,
    threadId,
  })
}

/**
 * Persists generated image or video bytes to `public/generated/<threadId>/<subfolder>/`
 * on the local filesystem and returns the lightweight public URL path.
 *
 * @param options - Media bytes, category folder, extension, prefix, and optional threadId.
 * @returns Public path (`/generated/<threadId>/<subfolder>/<filename>` or `/generated/<subfolder>/<filename>`).
 */
export async function persistGeneratedMedia(
  options: PersistGeneratedMediaOptions
): Promise<string> {
  const { bytes, category, extension, requestPayload, prefix, threadId } =
    options

  if (bytes.length > MAX_PERSISTED_MEDIA_BYTES) {
    throw new Error(
      `Generated media exceeds the ${MAX_PERSISTED_MEDIA_BYTES} byte size limit.`
    )
  }

  const safePrefix = slugify(prefix, "media")
  const uniqueSuffix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
  const filename = `${safePrefix}-${uniqueSuffix}.${extension}`

  const subfolder = resolveCategorySubdirectory(category)
  const safeThreadId = threadId ? slugify(threadId, "") : null
  if (threadId && !safeThreadId) {
    throw new Error(`Invalid thread identifier: ${threadId}`)
  }

  const directoryPath = safeThreadId
    ? path.join(
        /* turbopackIgnore: true */ PUBLIC_GENERATED_ROOT,
        safeThreadId,
        subfolder
      )
    : path.join(/* turbopackIgnore: true */ PUBLIC_GENERATED_ROOT, subfolder)

  const publicUrl = safeThreadId
    ? `/generated/${safeThreadId}/${subfolder}/${filename}`
    : `/generated/${subfolder}/${filename}`

  await mkdir(directoryPath, { recursive: true })
  const absoluteFilePath = path.join(
    /* turbopackIgnore: true */ directoryPath,
    filename
  )
  await writeFile(absoluteFilePath, bytes)

  if (requestPayload !== undefined) {
    await writeRequestRecord(absoluteFilePath, requestPayload)
  }

  return publicUrl
}

/**
 * Writes the fal request payload next to `mediaFilePath` as `<name>.json`, and
 * its `prompt` string as `<name>.txt`.
 *
 * Base64 `data:` URIs (reference images) are replaced by a short placeholder
 * stating their media type and size, so each record stays a few kilobytes
 * instead of duplicating every reference image.
 */
async function writeRequestRecord(
  mediaFilePath: string,
  payload: unknown
): Promise<void> {
  const json = JSON.stringify(
    payload,
    (_key, value: unknown) => {
      if (typeof value !== "string") return value
      const match = /^data:([^;,]+);base64,(.*)$/s.exec(value)
      if (!match) return value
      const bytes = Buffer.byteLength(match[2] ?? "", "base64")
      return `data:${match[1]};base64,<${bytes} bytes omitted>`
    },
    2
  )
  await writeFile(replaceExtension(mediaFilePath, "json"), `${json}\n`)

  const prompt = (payload as { prompt?: unknown } | null)?.prompt
  if (typeof prompt === "string") {
    await writeFile(replaceExtension(mediaFilePath, "txt"), prompt)
  }
}

/**
 * Saves a fal request payload as `<name>.json` and its `prompt` as `<name>.txt`
 * without any media file, for runs that skip rendering.
 *
 * @returns Public URLs of the JSON and TXT files.
 */
export async function persistRequestRecord(options: {
  category: GeneratedMediaCategory
  payload: { prompt: string } & Record<string, unknown>
  prefix: string
  threadId?: string
}): Promise<{ jsonUrl: string; txtUrl: string }> {
  const { category, payload, prefix, threadId } = options
  const safeThreadId = threadId ? slugify(threadId, "") : null
  if (threadId && !safeThreadId) {
    throw new Error(`Invalid thread identifier: ${threadId}`)
  }

  const name = `${slugify(prefix, "media")}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
  const subfolder = resolveCategorySubdirectory(category)
  const directoryPath = safeThreadId
    ? path.join(
        /* turbopackIgnore: true */ PUBLIC_GENERATED_ROOT,
        safeThreadId,
        subfolder
      )
    : path.join(/* turbopackIgnore: true */ PUBLIC_GENERATED_ROOT, subfolder)
  const publicBase = safeThreadId
    ? `/generated/${safeThreadId}/${subfolder}/${name}`
    : `/generated/${subfolder}/${name}`

  await mkdir(directoryPath, { recursive: true })
  await writeRequestRecord(
    path.join(/* turbopackIgnore: true */ directoryPath, `${name}.json`),
    payload
  )

  return { jsonUrl: `${publicBase}.json`, txtUrl: `${publicBase}.txt` }
}

/**
 * Resolves a public `/generated/...` asset path or existing `data:` / allowlisted
 * `https:` URL into a string suitable for passing to `@ai-sdk/fal` and
 * `@ai-sdk/openai` inputs.
 *
 * @param urlOrDataUri - Public asset path (`/generated/...`), data URI, or allowlisted remote URL.
 * @returns A `data:` URI or allowlisted remote `https:` URL.
 * @throws When given a remote URL whose host is not allowlisted.
 */
export async function resolveMediaToDataUri(
  urlOrDataUri: string
): Promise<string> {
  if (urlOrDataUri.startsWith("data:")) {
    return urlOrDataUri
  }

  if (urlOrDataUri.startsWith("https://")) {
    assertAllowedRemoteMediaUrl(urlOrDataUri)
    return urlOrDataUri
  }

  const resolvedPath = resolveSafeGeneratedFilePath(urlOrDataUri)
  const fileBytes = await readFile(resolvedPath)
  const ext = path.extname(resolvedPath).replace(/^\./, "").toLowerCase()
  const mimeType =
    MEDIA_MIME_BY_EXTENSION[ext as GeneratedMediaExtension] ?? "image/jpeg"

  return `data:${mimeType};base64,${fileBytes.toString("base64")}`
}
