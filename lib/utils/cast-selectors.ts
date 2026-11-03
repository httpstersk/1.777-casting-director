import type { CharacterSheetsProgress } from "@/lib/atoms"
import type {
  CharacterSheetStateEntry,
  FaceVariantResultItem,
  FaceVariantsBatchOutput,
} from "@/lib/pipeline/types"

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
 * Filters a casting batch output down to the successfully generated variants
 * whose 1-based `variantNumber` is in `selectedNumbersSet`.
 *
 * @param castingResult - Completed Face Variation Casting Director output, or null.
 * @param selectedNumbersSet - Set of selected 1-based variant numbers.
 * @returns Ordered list of selected `FaceVariantResultItem` objects.
 */
export function selectActiveVariants(
  castingResult: FaceVariantsBatchOutput | null,
  selectedNumbersSet: ReadonlySet<number>
): FaceVariantResultItem[] {
  if (!castingResult) return []

  return castingResult.variants.filter(
    (variant) =>
      selectedNumbersSet.has(variant.variantNumber) &&
      variant.success &&
      Boolean(variant.imageUrl)
  )
}
