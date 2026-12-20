/**
 * Centralized TanStack Query key factory for the 1.777 Casting Studio.
 */
export const castingQueryKeys = {
  /** Query key for the local agent provider availability check (`GET /api/agent-provider`). */
  agentProvider: ["casting", "agent-provider"] as const,
  /** Root namespace key for all casting queries. */
  all: ["casting"] as const,
  /** Query key for the local fal.ai API key status (`GET /api/provider-keys`). */
  /** Query key for the remaining credits of each provider (`GET /api/provider-balances`). */
  providerBalances: ["casting", "provider-balances"] as const,
  providerKeys: ["casting", "provider-keys"] as const,
  /**
   * Query key for one character-sheet generation input scoped to a thread.
   * `inputKey` includes the source fingerprint and generation attempt, so late
   * results cannot overwrite a newer generation in the same cast slot.
   */
  characterSheet: (threadId: string, variantNumber: number, inputKey: string) =>
    ["casting", "character-sheet", threadId, variantNumber, inputKey] as const,
  /** Prefix key matching all background character sheet queries (optionally scoped to a thread). */
  characterSheets: (threadId?: string) =>
    threadId
      ? (["casting", "character-sheet", threadId] as const)
      : (["casting", "character-sheet"] as const),
} as const
