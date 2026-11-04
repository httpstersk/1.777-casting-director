"use client"

import { useCallback } from "react"

import { persistUploadedMedia } from "@/lib/api"
import { MediaCategory, type MediaCategoryValue } from "@/lib/pipeline/constants"
import { readFileAsDataUri } from "@/lib/utils"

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
 */
export async function persistDataUriAndApply(
  options: PersistDataUriAndApplyOptions
): Promise<void> {
  const {
    activeThreadId,
    category = MediaCategory.Uploads,
    dataUri,
    isThreadsHydrated,
    onPersisted,
    prefix,
  } = options

  // Before hydration the thread ID is a placeholder; keep the data URI in memory.
  if (!isThreadsHydrated) return

  try {
    const { url } = await persistUploadedMedia({
      category,
      dataUri,
      prefix,
      threadId: activeThreadId,
    })
    onPersisted(url)
  } catch {
    // Retain the in-memory data URI if local filesystem persistence fails.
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
 * again with the final `/generated/...` URL.
 *
 * Shared by the selfie and scene-still upload handlers, which previously
 * duplicated this read-then-persist sequence.
 *
 * @param activeThreadId - Active thread ID for folder scoping.
 * @param isThreadsHydrated - True once IndexedDB thread history has hydrated.
 * @returns `{ uploadAndPersist }` bound to the given thread.
 */
export function useMediaUploadPersistence(
  activeThreadId: string,
  isThreadsHydrated: boolean
): { uploadAndPersist: (file: File, options: UploadAndPersistOptions) => Promise<void> } {
  const uploadAndPersist = useCallback(
    async (file: File, options: UploadAndPersistOptions): Promise<void> => {
      const { category, onFileName, onImage, prefix } = options
      const dataUri = await readFileAsDataUri(file)
      onFileName?.(file.name)
      onImage(dataUri)

      await persistDataUriAndApply({
        activeThreadId,
        category,
        dataUri,
        isThreadsHydrated,
        onPersisted: onImage,
        prefix,
      })
    },
    [activeThreadId, isThreadsHydrated]
  )

  return { uploadAndPersist }
}
