import { BURST_VIDEO_POLL_INTERVAL_MS } from "../constants"
import { sleep } from "./http"

/** Options for {@link pollJob}. */
export interface PollJobOptions<Job> {
  abortSignal?: AbortSignal
  /** Best-effort cancel, called once when the caller aborts. Must not throw. */
  cancel: () => Promise<void>
  /** Fetches the next state of the job. */
  fetchNext: () => Promise<Job>
  /** State right after submitting. */
  initial: Job
  /** Provider name for the timeout message. */
  label: string
  pollIntervalMs?: number
  /** Returns `true` once the job is done, or throws when it failed or was cancelled. */
  settle: (job: Job) => boolean
  timeoutMs: number
}

/**
 * Polls a remote job until `settle` reports it done. Honors a deadline,
 * sleeps in an abort-aware way, and cancels the remote job if the caller aborts.
 */
export async function pollJob<Job>(options: PollJobOptions<Job>): Promise<Job> {
  const { abortSignal } = options
  const deadline = Date.now() + options.timeoutMs
  let job = options.initial
  let timedOut = false
  try {
    while (!options.settle(job)) {
      if (Date.now() >= deadline) {
        timedOut = true
        throw new Error(`Timed out waiting for ${options.label}.`)
      }
      await sleep(options.pollIntervalMs ?? BURST_VIDEO_POLL_INTERVAL_MS, abortSignal)
      job = await options.fetchNext()
    }
    return job
  } catch (error) {
    if (abortSignal?.aborted || timedOut) await options.cancel()
    throw error
  }
}
