import { BURST_IDS } from "@/lib/pipeline/constants"
import type { BurstRun, DirectorFrameRef } from "@/lib/pipeline/types"

/**
 * Resolves the user's ordered Step 08 still selection (`imageUrl`s) to
 * {@link DirectorFrameRef}s using the current Frame Selects results.
 *
 * URLs whose still no longer exists (for example after a burst was
 * regenerated) are dropped, so the result is always safe to send to the
 * Epic Director in `@Image` order.
 *
 * @param selects - `burstRun.selects` holding the Frame Selects Editor output.
 * @param imageUrls - Ordered selected still URLs.
 * @returns The selected stills, in selection order, that still exist.
 */
export function resolveDirectorFrames(
  selects: BurstRun["selects"] | undefined,
  imageUrls: readonly string[]
): DirectorFrameRef[] {
  if (imageUrls.length === 0) return []

  const byUrl = new Map(
    BURST_IDS.flatMap((burstId) =>
      (selects?.[burstId]?.frames ?? []).map(
        (frame): [string, DirectorFrameRef] => [
          frame.imageUrl,
          {
            burstId,
            caption: frame.caption,
            imageUrl: frame.imageUrl,
            timestampSeconds: frame.timestampSeconds,
          },
        ]
      )
    )
  )

  return imageUrls.flatMap((url) => {
    const frame = byUrl.get(url)
    return frame ? [frame] : []
  })
}

/** Returns true when two resolved still lists contain the same stills in the same order. */
export function isSameDirectorFrames(
  a: readonly DirectorFrameRef[],
  b: readonly DirectorFrameRef[]
): boolean {
  return (
    a.length === b.length &&
    a.every(
      (frame, index) =>
        frame.imageUrl === b[index]?.imageUrl &&
        frame.burstId === b[index]?.burstId &&
        frame.caption === b[index]?.caption &&
        frame.timestampSeconds === b[index]?.timestampSeconds
    )
  )
}
