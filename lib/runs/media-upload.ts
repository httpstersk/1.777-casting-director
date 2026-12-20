"use client"

import { getDefaultStore } from "jotai"
import { useRef } from "react"

import { persistUploadedMedia } from "@/lib/api"
import { activeThreadIdAtom, isThreadsHydratedAtom } from "@/lib/atoms"
import {
  MAX_WARDROBE_IMAGES,
  MediaCategory,
  type MediaCategoryValue,
} from "@/lib/pipeline/constants"
import { readFileAsDataUri } from "@/lib/utils"

import { writeIfActiveThread } from "./active-thread-guard"

/** Options for {@link persistDataUriAndApply}. */
export interface PersistDataUriAndApplyOptions {
  /** Active thread ID, used for `public/generated/<threadId>/` folder scoping. */
  activeThreadId: string
  /** Destination subdirectory (defaults to `MediaCategory.Uploads`). */
  category?: MediaCategoryValue
  /** Base64 `data:` URI already held in memory (e.g. from `readFileAsDataUri`). */
  dataUri: string
  /** True once IndexedDB thread history has hydrated and `activeThreadId` is real. */
  isThreadsHydrated: boolean
  /** Called with the persisted `/generated/...` URL on success. Never called on failure. */
  onPersisted: (url: string) => void
  /** Descriptive filename prefix for the persisted file. */
  prefix: string
}

/**
 * Persists an in-memory data URI to `public/generated/<threadId>/<category>/`
 * and invokes `onPersisted` with its public URL, leaving the in-memory data
 * URI in place (and `onPersisted` uncalled) if hydration hasn't completed yet
 * or the local filesystem write fails.
 *
 * Shared by every "upload now, swap to the persisted URL once it lands"
 * flow: the selfie, the scene still, and each prop sheet image.
 *
 * @param options - Thread scoping, category, the data URI, and the success callback.
 * @returns The applied URL, or `undefined` when the in-memory image stays in use.
 */
export async function persistDataUriAndApply(
  options: PersistDataUriAndApplyOptions
): Promise<string | undefined> {
  const {
    activeThreadId,
    category = MediaCategory.Uploads,
    dataUri,
    isThreadsHydrated,
    onPersisted,
    prefix,
  } = options

  if (!isThreadsHydrated) return undefined

  try {
    const { url } = await persistUploadedMedia({
      category,
      dataUri,
      prefix,
      threadId: activeThreadId,
    })
    writeIfActiveThread(activeThreadId, () => onPersisted(url))
    return url
  } catch {
    // Retain the in-memory data URI if local filesystem persistence fails.
    return undefined
  }
}

/** Per-call options for the upload function returned by {@link useMediaUploadPersistence}. */
export interface UploadAndPersistOptions {
  /** Destination subdirectory (defaults to `MediaCategory.Uploads`). */
  category?: MediaCategoryValue
  /** Called once, synchronously, with the file's original name. */
  onFileName?: (fileName: string) => void
  /** Called first with the in-memory data URI, then again with the persisted URL. */
  onImage: (value: string) => void
  /** Descriptive filename prefix for the persisted file. */
  prefix: string
}

/**
 * Builds a reusable `uploadAndPersist(file, options)` function scoped to the
 * active thread: reads `file` as a data URI, applies it immediately via
 * `onImage`, then persists it to the local filesystem and calls `onImage`
 * again with the final `/generated/...` URL. Returns the final image value.
 *
 * Shared by the selfie and scene-still upload handlers, which previously
 * duplicated this read-then-persist sequence.
 *
 * @param activeThreadId - Active thread ID for folder scoping.
 * @param isThreadsHydrated - True once IndexedDB thread history has hydrated.
 * @returns `{ uploadAndPersist }` bound to the given thread.
 */
export function useMediaUploadPersistence(): {
  uploadAndPersist: (
    file: File,
    options: UploadAndPersistOptions
  ) => Promise<string | undefined>
} {
  const latestUpload = useRef<symbol | null>(null)

  async function uploadAndPersist(
    file: File,
    options: UploadAndPersistOptions
  ): Promise<string | undefined> {
    const store = getDefaultStore()
    const activeThreadId = store.get(activeThreadIdAtom)
    const isThreadsHydrated = store.get(isThreadsHydratedAtom)
    const { category, onFileName, onImage, prefix } = options
    const attempt = Symbol()
    latestUpload.current = attempt
    const isCurrent = () =>
      latestUpload.current === attempt &&
      store.get(activeThreadIdAtom) === activeThreadId
    const dataUri = await readFileAsDataUri(file)
    if (!isCurrent()) return
    onFileName?.(file.name)
    onImage(dataUri)

    const url = await persistDataUriAndApply({
      activeThreadId,
      category,
      dataUri,
      isThreadsHydrated,
      onPersisted: (url) => {
        if (isCurrent()) onImage(url)
      },
      prefix,
    })
    return isCurrent() ? (url ?? dataUri) : undefined
  }

  return { uploadAndPersist }
}

/** One uploaded image file read into an in-memory `data:` URI alongside its original name. */
export interface ReadImageUpload {
  dataUri: string
  fileName: string
}

/**
 * Filters `files` down to image files that fit within `maxCount - existingCount`
 * and reads each as a base64 `data:` URI with its original filename.
 */
export async function readCappedImageUploads(
  files: readonly File[],
  existingCount: number,
  maxCount: number
): Promise<ReadImageUpload[]> {
  const remaining = Math.max(0, maxCount - existingCount)
  const imageFiles = files
    .filter((file) => file.type.startsWith("image/"))
    .slice(0, remaining)
  if (imageFiles.length === 0) return []

  return Promise.all(
    imageFiles.map(async (file) => ({
      dataUri: await readFileAsDataUri(file),
      fileName: file.name,
    }))
  )
}

/**
 * Filters `files` down to images that fit within `maxCount - existingCount`
 * and reads each as a base64 `data:` URI.
 */
export async function readCappedImageFiles(
  files: readonly File[],
  existingCount: number,
  maxCount: number
): Promise<string[]> {
  const uploads = await readCappedImageUploads(files, existingCount, maxCount)
  return uploads.map((upload) => upload.dataUri)
}

/**
 * Filters `files` down to images that fit within the remaining wardrobe cap
 * and reads each as a base64 `data:` URI.
 */
export function readWardrobeImageFiles(
  files: readonly File[],
  existingCount: number
): Promise<string[]> {
  return readCappedImageFiles(files, existingCount, MAX_WARDROBE_IMAGES)
}

/**
 * Replaces the first occurrence of `target` in `items` with `replacement`.
 * Used when swapping an in-memory upload data URI for its persisted URL
 * without clobbering concurrent removals.
 */
export function replaceFirstMediaMatch(
  items: readonly string[],
  target: string,
  replacement: string
): string[] {
  const index = items.indexOf(target)
  if (index === -1) return [...items]
  const next = [...items]
  next[index] = replacement
  return next
}
