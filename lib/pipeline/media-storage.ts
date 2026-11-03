import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"

const PUBLIC_GENERATED_ROOT = path.join(process.cwd(), "public", "generated")

/** Options for persisting generated binary media to `public/generated/`. */
export interface PersistGeneratedMediaOptions {
  /** Raw binary contents of the generated image or video. */
  bytes: Uint8Array
  /** Subdirectory under `public/generated/`. */
  category: "bursts" | "sheets" | "variants"
  /** File extension without a leading dot. */
  extension: "jpg" | "mp4" | "png"
  /** MIME type used if falling back to a base64 data URI. */
  mediaType: string
  /** Descriptive filename prefix. */
  prefix: string
}

/**
 * Persists generated image or video bytes to `public/generated/<category>/`
 * and returns the lightweight public URL path. Falls back to an inline
 * base64 data URI if the filesystem is read-only.
 *
 * @param options - Media bytes, category folder, extension, and prefix.
 * @returns Public path (`/generated/...`) or `data:` URI fallback.
 */
export async function persistGeneratedMedia(
  options: PersistGeneratedMediaOptions
): Promise<string> {
  const { bytes, category, extension, mediaType, prefix } = options
  const safePrefix = prefix
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const filename = `${safePrefix}-${uniqueSuffix}.${extension}`
  const directoryPath = path.join(PUBLIC_GENERATED_ROOT, category)
  const absoluteFilePath = path.join(directoryPath, filename)

  try {
    await mkdir(directoryPath, { recursive: true })
    await writeFile(absoluteFilePath, bytes)
    return `/generated/${category}/${filename}`
  } catch {
    const base64 = Buffer.from(bytes).toString("base64")
    return `data:${mediaType};base64,${base64}`
  }
}

/**
 * Resolves a public `/generated/...` asset path or existing `data:` / `https:`
 * URL into a string suitable for passing to `@ai-sdk/fal` model inputs.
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

  if (!urlOrDataUri.startsWith("/generated/")) {
    throw new Error(`Unsupported media reference path: ${urlOrDataUri}`)
  }

  const relativePath = urlOrDataUri.replace(/^\/generated\//, "")
  const resolvedPath = path.resolve(PUBLIC_GENERATED_ROOT, relativePath)
  const relativeFromRoot = path.relative(PUBLIC_GENERATED_ROOT, resolvedPath)
  if (relativeFromRoot.startsWith("..") || path.isAbsolute(relativeFromRoot)) {
    throw new Error("Invalid generated media path traversal attempt.")
  }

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
