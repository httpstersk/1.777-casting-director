import { getDefaultStore } from "jotai"

import { activeThreadIdAtom } from "@/lib/atoms"

/**
 * Invokes `apply` only if `threadId` still matches the live `activeThreadIdAtom`
 * value, read directly from the jotai store rather than a closure captured when
 * the async request was started.
 *
 * Every mutation hook that writes a background result (a streamed agent event,
 * a single-tile regeneration, a frame-selects pass) into shared studio atoms
 * must route that write through this guard. Without it, a result that resolves
 * after the user has switched threads would land in the newly active thread's
 * state instead of being discarded.
 *
 * @param threadId - Thread ID captured when the async request was started.
 * @param apply - Callback applying the result; runs only if the thread is still active.
 */
export function writeIfActiveThread(threadId: string, apply: () => void): void {
  if (getDefaultStore().get(activeThreadIdAtom) !== threadId) return
  apply()
}
