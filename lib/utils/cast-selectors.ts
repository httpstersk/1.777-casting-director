import type { CharacterSheetsProgress } from "@/lib/atoms"
import type { DirectorCastRequestRef } from "@/lib/api"
import {
  DIRECT_CAST_VARIANT,
  resolveCharacterLabel,
} from "@/lib/pipeline/constants"
import type {
  BurstCharacterSheetRef,
  CastingRun,
  CharacterSheetResult,
  CharacterVideoSheet,
  CharacterVoice,
  CharacterSheetStateEntry,
  ExtraCharacter,
  FaceVariantResultItem,
} from "@/lib/pipeline/types"
import {
  getVideoSheetPlaybackUrl,
  isVideoSheetReady,
} from "@/lib/video-sheets/machine"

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

  // Check active refetch and error states before returning a cached sheet so
  // regenerating a ready sheet immediately transitions the tile to generating
  // (keeping the previous sheet URL only as a backdrop) and surfaces failures.
  if (isFetching) {
    return {
      label: variant.label,
      prompt: resolvedSheet?.prompt,
      sheetImageUrl: resolvedSheet?.sheetImageUrl,
      status: "pending",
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

  // The variant's label, not the sheet's: an additional character can be
  // renamed after its sheet was generated, and the new name should win.
  if (resolvedSheet) {
    return {
      label: variant.label,
      prompt: resolvedSheet.prompt,
      sheetImageUrl: resolvedSheet.sheetImageUrl,
      status: "ready",
      variantNumber: variant.variantNumber,
    }
  }

  if (isSelected && status === "pending") {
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
 * Attaches each character's current voice, opted-in Character Video Sheet, and
 * signature moves notes to their sheet reference, for every Epic Director request.
 * All maps are keyed by cast slot.
 *
 * @param sheets - Sheet references of the cast the Director uses.
 * @param voices - The thread's voices keyed by cast slot.
 * @param videoSheets - Optional Step 04 Character Video Sheets keyed by cast slot.
 * @param performanceNotes - Optional per-character signature-move notes keyed by cast slot.
 */
export function withCastVoices(
  sheets: readonly BurstCharacterSheetRef[],
  voices: Readonly<Record<number, CharacterVoice | undefined>>,
  videoSheets?: Readonly<Record<number, CharacterVideoSheet | undefined>>,
  performanceNotes?: Readonly<Record<number, string | undefined>>,
  voiceAccents?: Readonly<Record<number, string | undefined>>
): DirectorCastRequestRef[] {
  return sheets.map((sheet) => {
    const videoSheet = videoSheets?.[sheet.variantNumber]
    const playbackUrl =
      isVideoSheetReady(videoSheet) && videoSheet.useInDirector
        ? getVideoSheetPlaybackUrl(videoSheet)
        : undefined
    const signatureNotes =
      performanceNotes?.[sheet.variantNumber]?.trim() ||
      videoSheet?.signatureNotes?.trim() ||
      undefined
    const voiceAccent =
      voiceAccents?.[sheet.variantNumber]?.trim() ||
      videoSheet?.sourceVoiceAccent?.trim() ||
      undefined

    return {
      ...sheet,
      ...(signatureNotes ? { signatureNotes } : {}),
      ...(playbackUrl ? { videoSheetUrl: playbackUrl } : {}),
      ...(voiceAccent ? { voiceAccent } : {}),
      voiceAudioUrl: voices[sheet.variantNumber]?.audioUrl,
    }
  })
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
  const counts = entries.reduce(
    (counts, entry) => {
      if (entry.status === "ready" && entry.sheetImageUrl) {
        return { ...counts, completed: counts.completed + 1 }
      }
      if (entry.status === "error") {
        return { ...counts, errored: counts.errored + 1 }
      }
      if (entry.status === "pending") {
        return { ...counts, pending: counts.pending + 1 }
      }
      return counts
    },
    { completed: 0, errored: 0, pending: 0 }
  )

  return {
    ...counts,
    isAllReady: entries.length > 0 && counts.completed === entries.length,
    total: entries.length,
  }
}

/**
 * Builds the wardrobe directive for direct-to-sheet characters (Skip casting
 * and Additional characters), overriding the default "keep clothing from the
 * portrait" wording whenever the user supplies wardrobe notes and/or images.
 */
export function resolveDirectWardrobeText(
  wardrobeNotes?: string,
  hasWardrobeImages = false
): string {
  const trimmed = wardrobeNotes?.trim()
  if (trimmed && hasWardrobeImages) return trimmed
  if (trimmed) {
    return `Dress the character across all three panels (including the Portrait collar, overriding any clothing shown in the reference portrait) in: ${trimmed}, extended naturally to matching footwear.`
  }
  if (hasWardrobeImages) {
    return "Match the exact clothing shown in the attached wardrobe reference image(s), extended naturally to matching footwear."
  }
  return DIRECT_CAST_VARIANT.wardrobe
}

/**
 * Presents an additional character as a ready variant, so it flows through the
 * same character sheet query, progress, and retry machinery as the main cast.
 * Uses the photo as uploaded, dressed in any optional wardrobe attached to it.
 */
export function buildExtraCharacterVariant(
  character: ExtraCharacter
): FaceVariantResultItem {
  return {
    imageUrl: character.imageUrl,
    label: resolveCharacterLabel(character.slot, character.label),
    prompt: DIRECT_CAST_VARIANT.prompt,
    status: "ready",
    transformation: DIRECT_CAST_VARIANT.transformation,
    variantNumber: character.slot,
    wardrobe: resolveDirectWardrobeText(
      character.wardrobeNotes,
      (character.wardrobeImages?.length ?? 0) > 0
    ),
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
