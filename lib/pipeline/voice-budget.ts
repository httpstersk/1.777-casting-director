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
  const sorted = durations.toSorted((a, b) => a - b)
  const { share } = sorted.reduce(
    (state, duration, index) => {
      if (state.settled) return state
      if (duration > state.share) return { ...state, settled: true }

      const budget = state.budget - duration
      const remaining = sorted.length - index - 1
      return {
        ...state,
        budget,
        share: remaining > 0 ? budget / remaining : state.share,
      }
    },
    {
      budget: budgetSeconds,
      settled: false,
      share: budgetSeconds / sorted.length,
    }
  )

  return durations.map((duration) => Math.min(duration, share))
}
