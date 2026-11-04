import {
  mkdir,
  readFile,
  rename,
  rmdir,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises"
import path from "node:path"

const PUBLIC_GENERATED_ROOT = path.join(process.cwd(), "public", "generated")

/** Supported local filesystem subdirectories under `public/generated/`. */
export type GeneratedMediaCategory =
  | "bursts"
  | "selects"
  | "sheets"
  | "uploads"
  | "variants"
  | "01-uploads"
  | "02-variants"
  | "03-sheets"
  | "04-bursts"
  | "05-selects"

/** Supported binary file extensions for local media persistence. */
export type GeneratedMediaExtension = "jpg" | "mp4" | "png" | "webp"

/** Canonical mapping from logical categories to numbered subfolders. */
export const CATEGORY_SUBDIRECTORY_MAP: Record<string, string> = {
  bursts: "04-bursts",
  casting: "02-variants",
  selects: "05-selects",
  sheets: "03-sheets",
  uploads: "01-uploads",
  variants: "02-variants",
}

/**
 * Resolves a category string to its numbered subdirectory name
 * (e.g. `"uploads"` -> `"01-uploads"`, `"sheets"` -> `"03-sheets"`).
 */
export function resolveCategorySubdirectory(category: string): string {
  const normalized = category.toLowerCase().trim()
  if (/^\d{2}-/.test(normalized)) {
    return normalized.replace(/[^a-z0-9-_]+/g, "-")
  }
  return (
    CATEGORY_SUBDIRECTORY_MAP[normalized] ??
    (normalized.replace(/[^a-z0-9-_]+/g, "-") || "01-uploads")
  )
}

/** Options for persisting a base64 `data:` URI to `public/generated/`. */
export interface PersistDataUriMediaOptions {
  /** Subdirectory under `public/generated/<threadId>/`. Defaults to `"01-uploads"`. */
  category?: GeneratedMediaCategory | string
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
  category: GeneratedMediaCategory | string
  /** File extension without a leading dot. */
  extension: GeneratedMediaExtension
  /** Descriptive filename prefix. */
  mediaType?: string
  /** Descriptive filename prefix. */
  prefix: string
  /** Optional thread identifier (e.g. `YYYY-MM-DD-HHmmss`) for folder scoping. */
  threadId?: string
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
  const resolvedPath = path.resolve(PUBLIC_GENERATED_ROOT, relativePath)
  const relativeFromRoot = path.relative(PUBLIC_GENERATED_ROOT, resolvedPath)
  if (relativeFromRoot.startsWith("..") || path.isAbsolute(relativeFromRoot)) {
    throw new Error("Invalid generated media path traversal attempt.")
  }

  return resolvedPath
}

function sanitizeThreadId(threadId: string): string {
  return threadId.replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/^-+|-+$/g, "")
}

function resolveSafeThreadDirectory(threadId: string): string {
  const safeThreadId = sanitizeThreadId(threadId)
  if (!safeThreadId) {
    throw new Error(`Invalid thread identifier: ${threadId}`)
  }

  const resolvedPath = path.resolve(PUBLIC_GENERATED_ROOT, safeThreadId)
  const relativeFromRoot = path.relative(PUBLIC_GENERATED_ROOT, resolvedPath)
  if (
    !relativeFromRoot ||
    relativeFromRoot.startsWith("..") ||
    path.isAbsolute(relativeFromRoot)
  ) {
    throw new Error("Invalid generated media path traversal attempt.")
  }

  return resolvedPath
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

        // Attempt to clean up empty parent directories up to PUBLIC_GENERATED_ROOT
        try {
          let parentDir = path.dirname(resolvedPath)
          while (
            parentDir !== PUBLIC_GENERATED_ROOT &&
            parentDir.startsWith(PUBLIC_GENERATED_ROOT)
          ) {
            await rmdir(parentDir)
            parentDir = path.dirname(parentDir)
          }
        } catch {
          // Parent dir is not empty or cannot be removed
        }
      } catch {
        // Ignore missing files or already-cleaned paths
      }
    })
  )

  return deletedCount
}

/**
 * Persists a base64 `data:` URI (such as an uploaded selfie or scene visual still)
 * to `public/generated/<threadId>/<subfolder>/` on the local filesystem and returns its
 * public `/generated/...` path.
 *
 * @param options - Data URI, target category folder, filename prefix, and optional threadId.
 * @returns Public path (`/generated/...`).
 */
export async function persistDataUriMedia(
  options: PersistDataUriMediaOptions
): Promise<string> {
  const { category = "01-uploads", dataUri, prefix, threadId } = options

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
  const { bytes, category, extension, prefix, threadId } = options
  const safePrefix =
    prefix
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || "media"
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const filename = `${safePrefix}-${uniqueSuffix}.${extension}`

  const subfolder = resolveCategorySubdirectory(category)
  const safeThreadId = threadId ? sanitizeThreadId(threadId) : null

  const directoryPath = safeThreadId
    ? path.join(PUBLIC_GENERATED_ROOT, safeThreadId, subfolder)
    : path.join(PUBLIC_GENERATED_ROOT, subfolder)

  const publicUrl = safeThreadId
    ? `/generated/${safeThreadId}/${subfolder}/${filename}`
    : `/generated/${subfolder}/${filename}`

  await mkdir(directoryPath, { recursive: true })
  const absoluteFilePath = path.join(directoryPath, filename)
  await writeFile(absoluteFilePath, bytes)

  return publicUrl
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
