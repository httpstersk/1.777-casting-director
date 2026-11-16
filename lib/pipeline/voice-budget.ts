import { DIRECTOR_VOICE_BUDGET_SECONDS } from "./constants"

/**
 * Splits a combined audio budget across voice clips. Clips that fit their even
 * share keep their full length, and the seconds they leave over go to the
 * longer clips, so a short voice is never cut to make room for a long one.
 *
 * @param durations - Length in seconds of each voice clip, in order.
 * @param budgetSeconds - Combined seconds allowed across all clips.
 * @returns Seconds each clip may use, in the same order. Never above its own length.
 */
export function allocateVoiceSeconds(
  durations: readonly number[],
  budgetSeconds: number = DIRECTOR_VOICE_BUDGET_SECONDS
): number[] {
  const allocation = durations.map(() => 0)
  let remainingBudget = budgetSeconds
  let pending = durations
    .map((duration, index) => ({ duration, index }))
    .toSorted((a, b) => a.duration - b.duration)

  while (pending.length > 0) {
    const share = remainingBudget / pending.length
    const [shortest, ...rest] = pending
    if (shortest.duration > share) {
      for (const clip of pending) allocation[clip.index] = share
      break
    }
    allocation[shortest.index] = shortest.duration
    remainingBudget -= shortest.duration
    pending = rest
  }

  return allocation
}
