import { mkdir, readFile, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

const PUBLIC_GENERATED_ROOT = path.join(process.cwd(), "public", "generated")

/** Supported local filesystem subdirectories under `public/generated/`. */
export type GeneratedMediaCategory =
  "bursts" | "sheets" | "uploads" | "variants"

/** Supported binary file extensions for local media persistence. */
export type GeneratedMediaExtension = "jpg" | "mp4" | "png" | "webp"

/** Options for persisting a base64 `data:` URI to `public/generated/`. */
export interface PersistDataUriMediaOptions {
  /** Subdirectory under `public/generated/`. Defaults to `"uploads"`. */
  category?: GeneratedMediaCategory
  /** Base64 `data:` URI or existing `/generated/...` path. */
  dataUri: string
  /** Descriptive filename prefix. */
  prefix: string
}

/** Options for persisting generated binary media to `public/generated/`. */
export interface PersistGeneratedMediaOptions {
  /** Raw binary contents of the generated image or video. */
  bytes: Uint8Array
  /** Subdirectory under `public/generated/`. */
  category: GeneratedMediaCategory
  /** File extension without a leading dot. */
  extension: GeneratedMediaExtension
  /** Descriptive filename prefix. */
  mediaType?: string
  /** Descriptive filename prefix. */
  prefix: string
}

function resolveSafeGeneratedFilePath(publicUrl: string): string {
  if (!publicUrl.startsWith("/generated/")) {
    throw new Error(`Unsupported media reference path: ${publicUrl}`)
  }

  const relativePath = publicUrl.replace(/^\/generated\//, "")
  const resolvedPath = path.resolve(PUBLIC_GENERATED_ROOT, relativePath)
  const relativeFromRoot = path.relative(PUBLIC_GENERATED_ROOT, resolvedPath)
  if (relativeFromRoot.startsWith("..") || path.isAbsolute(relativeFromRoot)) {
    throw new Error("Invalid generated media path traversal attempt.")
  }

  return resolvedPath
}

function inferExtensionFromMimeType(mimeType: string): GeneratedMediaExtension {
  const normalized = mimeType.toLowerCase().trim()
  if (normalized === "image/png") return "png"
  if (normalized === "image/webp") return "webp"
  if (normalized === "video/mp4") return "mp4"
  return "jpg"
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
  let deletedCount = 0

  await Promise.all(
    Array.from(uniqueUrls).map(async (url) => {
      try {
        const resolvedPath = resolveSafeGeneratedFilePath(url)
        await unlink(resolvedPath)
        deletedCount += 1
      } catch {
        // Ignore missing files or already-cleaned paths
      }
    })
  )

  return deletedCount
}

/**
 * Persists a base64 `data:` URI (such as an uploaded selfie or scene visual still)
 * to `public/generated/<category>/` on the local filesystem and returns its
 * public `/generated/...` path.
 *
 * @param options - Data URI, target category folder, and filename prefix.
 * @returns Public path (`/generated/...`).
 */
export async function persistDataUriMedia(
  options: PersistDataUriMediaOptions
): Promise<string> {
  const { category = "uploads", dataUri, prefix } = options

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
  const extension = inferExtensionFromMimeType(mimeType)

  return persistGeneratedMedia({
    bytes,
    category,
    extension,
    mediaType: mimeType,
    prefix,
  })
}

/**
 * Persists generated image or video bytes to `public/generated/<category>/`
 * on the local filesystem and returns the lightweight public URL path.
 *
 * @param options - Media bytes, category folder, extension, and prefix.
 * @returns Public path (`/generated/<category>/<filename>`).
 */
export async function persistGeneratedMedia(
  options: PersistGeneratedMediaOptions
): Promise<string> {
  const { bytes, category, extension, prefix } = options
  const safePrefix =
    prefix
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || category
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const filename = `${safePrefix}-${uniqueSuffix}.${extension}`
  const directoryPath = path.join(PUBLIC_GENERATED_ROOT, category)
  const absoluteFilePath = path.join(directoryPath, filename)

  await mkdir(directoryPath, { recursive: true })
  await writeFile(absoluteFilePath, bytes)
  return `/generated/${category}/${filename}`
}

/**
 * Resolves a public `/generated/...` asset path or existing `data:` / `https:`
 * URL into a string suitable for passing to `@ai-sdk/fal` and `@ai-sdk/openai` inputs.
 *
 * @param urlOrDataUri - Public asset path (`/generated/...`), data URI, or remote URL.
 * @returns A `data:` URI or remote `https:` URL.
 */
export async function resolveMediaToDataUri(
  urlOrDataUri: string
): Promise<string> {
  if (
    urlOrDataUri.startsWith("data:") ||
    urlOrDataUri.startsWith("http://") ||
    urlOrDataUri.startsWith("https://")
  ) {
    return urlOrDataUri
  }

  const resolvedPath = resolveSafeGeneratedFilePath(urlOrDataUri)
  const fileBytes = await readFile(resolvedPath)
  const ext = path.extname(resolvedPath).toLowerCase()
  const mimeType =
    ext === ".png"
      ? "image/png"
      : ext === ".webp"
        ? "image/webp"
        : ext === ".mp4"
          ? "video/mp4"
          : "image/jpeg"

  return `data:${mimeType};base64,${fileBytes.toString("base64")}`
}
