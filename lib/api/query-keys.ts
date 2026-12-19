/**
 * Centralized TanStack Query mutation keys for the 1.777 Casting Studio.
 */
export const castingMutationKeys = {
  /** Mutation key for Step 7 Burst Shooting Director (`POST /api/burst-videos`). */
  burstVideos: ["casting", "burst-videos"] as const,
  /** Mutation key for Step 2 Face Variation Casting Director (`POST /api/casting-variants`). */
  castingVariants: ["casting", "variants"] as const,
} as const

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
  /** Query key for a single variant's character sheet scoped to a thread. */
  characterSheet: (threadId: string, variantNumber: number) =>
    ["casting", "character-sheet", threadId, variantNumber] as const,
  /** Prefix key matching all background character sheet queries (optionally scoped to a thread). */
  characterSheets: (threadId?: string) =>
    threadId
      ? (["casting", "character-sheet", threadId] as const)
      : (["casting", "character-sheet"] as const),
} as const
