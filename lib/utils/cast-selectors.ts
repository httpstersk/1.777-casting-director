import type { CharacterSheetsProgress } from "@/lib/atoms"
import type {
  CastingRun,
  CharacterSheetResult,
  CharacterSheetStateEntry,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"

/** Input snapshot for deriving a single variant's character sheet state entry. */
export interface BuildCharacterSheetEntryInput {
  /** Persisted character sheet from IndexedDB/Jotai, if available. */
  cachedSheet?: CharacterSheetResult
  /** Query error object when `isError` is true. */
  error?: unknown
  /** Whether the TanStack Query is in an error state. */
  isError: boolean
  /** Whether the TanStack Query is actively fetching. */
  isFetching: boolean
  /** Whether this variant is selected by the user. */
  isSelected: boolean
  /** Resolved query data from TanStack Query, if available. */
  queryData?: CharacterSheetResult
  /** Query lifecycle status. */
  status: "error" | "pending" | "success"
  /** Source variant item. */
  variant: FaceVariantResultItem
}

/**
 * Derives a `CharacterSheetStateEntry` for a single variant from its TanStack Query
 * status and persisted IndexedDB sheet record.
 */
export function buildCharacterSheetStateEntry({
  cachedSheet,
  error,
  isError,
  isFetching,
  isSelected,
  queryData,
  status,
  variant,
}: BuildCharacterSheetEntryInput): CharacterSheetStateEntry {
  const resolvedSheet = queryData ?? cachedSheet

  if (resolvedSheet) {
    return {
      label: resolvedSheet.label,
      prompt: resolvedSheet.prompt,
      sheetImageUrl: resolvedSheet.sheetImageUrl,
      status: "ready",
      variantNumber: variant.variantNumber,
    }
  }

  if (isError) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Character sheet generation failed.",
      label: variant.label,
      status: "error",
      variantNumber: variant.variantNumber,
    }
  }

  if (isFetching || (isSelected && status === "pending")) {
    return {
      label: variant.label,
      status: "pending",
      variantNumber: variant.variantNumber,
    }
  }

  return {
    label: variant.label,
    status: "idle",
    variantNumber: variant.variantNumber,
  }
}

/**
 * Computes aggregate progress metrics across all currently selected character sheets.
 *
 * @param entries - Ordered character sheet state entries for selected variants.
 * @returns Progress counts and readiness flag.
 */
export function computeCharacterSheetsProgress(
  entries: readonly CharacterSheetStateEntry[]
): CharacterSheetsProgress {
  let completed = 0
  let errored = 0
  let pending = 0

  for (const entry of entries) {
    if (entry.status === "ready" && entry.sheetImageUrl) {
      completed += 1
    } else if (entry.status === "error") {
      errored += 1
    } else if (entry.status === "pending") {
      pending += 1
    }
  }

  return {
    completed,
    errored,
    isAllReady: entries.length > 0 && completed === entries.length,
    pending,
    total: entries.length,
  }
}

/**
 * Filters a casting run down to the ready variants whose 1-based `variantNumber`
 * is in `selectedNumbersSet`.
 *
 * @param castingRun - Progressive or completed Face Variation Casting Director run, or null.
 * @param selectedNumbersSet - Set of selected 1-based variant numbers.
 * @returns Ordered list of selected `FaceVariantResultItem` objects.
 */
export function selectActiveVariants(
  castingRun: CastingRun | null,
  selectedNumbersSet: ReadonlySet<number>
): FaceVariantResultItem[] {
  if (!castingRun) return []

  return castingRun.variants.filter(
    (variant) =>
      selectedNumbersSet.has(variant.variantNumber) &&
      variant.status === "ready" &&
      Boolean(variant.imageUrl)
  )
}
