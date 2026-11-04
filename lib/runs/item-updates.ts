import type { AssetStatus } from "@/lib/pipeline/types"

/** Minimal shape shared by every generated asset result item (portrait, sheet, burst clip). */
export interface AssetLike {
  /** Error message present when `status` is `"error"`. */
  error?: string
  /** Lifecycle status of this asset. */
  status: AssetStatus
}

/**
 * Returns `items` with the entry matched by `keyOf(item) === targetKey` replaced
 * by `updater(item)`. All other entries are returned unchanged (same references).
 *
 * Centralizes the `items.map((item) => (matches ? updated : item))` pattern
 * repeated across every per-tile regeneration path (casting variants, burst
 * clips, frame selects).
 *
 * @param items - Source list.
 * @param keyOf - Extracts the comparison key from an item (e.g. `variantNumber`, `burstId`).
 * @param targetKey - Key of the single item to replace.
 * @param updater - Builds the replacement item from the matched item.
 * @returns A new array with only the matched item replaced.
 */
export function updateItemBy<TItem, TKey>(
  items: readonly TItem[],
  keyOf: (item: TItem) => TKey,
  targetKey: TKey,
  updater: (item: TItem) => TItem
): TItem[] {
  return items.map((item) =>
    keyOf(item) === targetKey ? updater(item) : item
  )
}

/**
 * Marks every `"generating"` item in `items` as `"error"` with `message`,
 * leaving `"ready"` and already-`"error"` items untouched.
 *
 * Used when a run-level stream fails (abort aside) and every in-flight tile
 * must be marked failed rather than left spinning forever.
 *
 * @param items - Source list.
 * @param message - Error message applied to every in-flight item.
 * @returns A new array with in-flight items marked failed.
 */
export function failPendingItems<TItem extends AssetLike>(
  items: readonly TItem[],
  message: string
): TItem[] {
  return items.map((item) =>
    item.status === "generating" ? markError(item, message) : item
  )
}

/**
 * Returns `item` reset to `"error"` with `message`, clearing nothing else.
 *
 * @param item - Item to mark failed.
 * @param message - Error message to attach.
 * @returns A new item with `status: "error"` and `error: message`.
 */
export function markError<TItem extends AssetLike>(
  item: TItem,
  message: string
): TItem {
  return { ...item, error: message, status: "error" }
}

/**
 * Returns `item` reset to `"generating"`, clearing any previous error and
 * stamping `startedAt` for elapsed-time display.
 *
 * @param item - Item to mark in-flight.
 * @param startedAt - Epoch milliseconds when generation (re)started.
 * @returns A new item with `status: "generating"`, no `error`, and `startedAt` set.
 */
export function markGenerating<TItem extends AssetLike & { startedAt?: number }>(
  item: TItem,
  startedAt: number
): TItem {
  return { ...item, error: undefined, startedAt, status: "generating" }
}
