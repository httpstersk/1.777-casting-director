/**
 * Session-only registry of media-generation jobs, refcounted per thread.
 *
 * A thread switch no longer aborts media runs, so a thread record can hold
 * legitimately in-flight states. `applyThreadToStudio` asks
 * {@link hasLiveThreadJobs} whether those states have a live job behind them
 * before settling them as interrupted; after a page reload the registry is
 * empty and every in-flight state restores as retryable, as before.
 */

const jobCounts = new Map<string, number>()
const settledListeners = new Set<() => void>()

/** Calls `listener` each time a media-generation job is released. Returns an unsubscribe function. */
export function onThreadJobSettled(listener: () => void): () => void {
  settledListeners.add(listener)
  return () => {
    settledListeners.delete(listener)
  }
}

/**
 * Marks the start of a media-generation job for `threadId` and returns its
 * release function. Always pair with `finally`, so a crashed job cannot keep
 * its thread looking live forever.
 */
export function beginThreadJob(threadId: string): () => void {
  jobCounts.set(threadId, (jobCounts.get(threadId) ?? 0) + 1)
  let released = false
  return () => {
    if (released) return
    released = true
    const remaining = (jobCounts.get(threadId) ?? 1) - 1
    if (remaining <= 0) jobCounts.delete(threadId)
    else jobCounts.set(threadId, remaining)
    for (const listener of settledListeners) listener()
  }
}

/** True while at least one media-generation job is in flight for `threadId`. */
export function hasLiveThreadJobs(threadId: string): boolean {
  return (jobCounts.get(threadId) ?? 0) > 0
}

/**
 * Runs an async job tracked under `threadId` via {@link beginThreadJob},
 * guaranteeing release (and optional `onFinally` cleanup) without requiring a
 * `try/finally` inside a React hook body.
 */
export async function withThreadJob<T>(
  threadId: string,
  task: () => Promise<T>,
  onFinally?: () => void
): Promise<T> {
  const endJob = beginThreadJob(threadId)
  try {
    return await task()
  } finally {
    onFinally?.()
    endJob()
  }
}
