import type { RunStatus } from "@/lib/pipeline/types"

import { type AssetLike, failPendingItems } from "./item-updates"

/** Every run status, in the order a run normally moves through them. */
export const RUN_STATUSES = [
  "waiting",
  "directing",
  "generating",
  "done",
  "error",
] as const satisfies readonly RunStatus[]

/** Statuses of a run that has not settled yet. */
export const RUN_IN_FLIGHT_STATUSES = [
  "waiting",
  "directing",
  "generating",
] as const satisfies readonly RunStatus[]

/**
 * Which status a run may move to next. `done` and `error` are settled; a new
 * run replaces them rather than continuing them, so they list no successors
 * here and a start event (`startRun`) is the only way out.
 */
export const RUN_TRANSITIONS = {
  directing: ["generating", "done", "error"],
  done: [],
  error: [],
  generating: ["done", "error"],
  waiting: ["directing", "generating", "done", "error"],
} as const satisfies Record<RunStatus, readonly RunStatus[]>

/** True while a run is staging, directing, or generating (it has not settled yet). */
export function isRunInFlight(
  run: { status: RunStatus } | null | undefined
): boolean {
  return run ? RUN_IN_FLIGHT_STATUSES.some((status) => status === run.status) : false
}

/** True before the agent's plan arrives: the run is waiting on its inputs or directing. */
export function isRunPrePlan(
  run: { status: RunStatus } | null | undefined
): boolean {
  return run?.status === "waiting" || run?.status === "directing"
}

/** True when a run may move from `from` to `to`. */
export function canRunTransition(from: RunStatus, to: RunStatus): boolean {
  return (RUN_TRANSITIONS[from] as readonly RunStatus[]).includes(to)
}

/**
 * How a saved run comes back after a reload. A run cannot outlive its page, so
 * it is `done` if it holds any tile and `error` otherwise. A saved error keeps
 * its message; a run that never produced a tile gets `interruptedMessage`.
 */
export function restoreRunOutcome(
  saved: { error?: string; status: RunStatus },
  hasItems: boolean,
  interruptedMessage: string
): { error: string | undefined; status: "done" | "error" } {
  return {
    error:
      saved.status === "error"
        ? saved.error
        : !hasItems && saved.status !== "done"
          ? interruptedMessage
          : undefined,
    status: hasItems ? "done" : "error",
  }
}

/** Message put on a tile that was still generating when its run ended. */
export const UNFINISHED_ITEM_MESSAGE = "Generation ended before this finished."

/** Message put on a run whose stream closed without a result. */
export const UNFINISHED_RUN_MESSAGE =
  "The run ended before it finished. Try again."

/**
 * How a run ends when it stops without a clean `done` event (stream closed,
 * or the thread was restored): tiles still generating become retryable errors,
 * and the run is `done` if it holds any tile, otherwise `error`. This is the
 * rule `migrateThreadRecord` applies on reload.
 */
export function settleRun<TItem extends AssetLike>(
  items: readonly TItem[],
  message: string
): { error: string | undefined; items: TItem[]; status: "done" | "error" } {
  const settled = failPendingItems(items, message)
  return settled.length > 0
    ? { error: undefined, items: settled, status: "done" }
    : { error: message, items: settled, status: "error" }
}
