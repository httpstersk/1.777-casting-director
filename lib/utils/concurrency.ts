/**
 * Executes an asynchronous mapper over `items` with bounded concurrency,
 * preserving the original input order in the returned array.
 *
 * @param items - Ordered collection of items to process.
 * @param concurrency - Maximum number of promises in flight simultaneously.
 * @param worker - Async callback invoked for each item and its 0-based index.
 * @returns Ordered array of resolved results.
 */
export async function runWithConcurrency<TInput, TOutput>(
  items: readonly TInput[],
  concurrency: number,
  worker: (item: TInput, index: number) => Promise<TOutput>
): Promise<TOutput[]> {
  const results = new Array<TOutput>(items.length)
  const queue = items.entries()

  async function runWorker(): Promise<void> {
    // Every worker pulls from the same iterator, claiming the next item before
    // awaiting it. Results are written only by the worker that owns the index.
    for (const [index, item] of queue) {
      results[index] = await worker(item, index)
    }
  }

  const workerCount = Math.max(1, Math.min(concurrency, items.length))
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()))
  return results
}

/**
 * Creates a limiter that runs tasks as they are submitted, keeping at most
 * `concurrency` in flight and queueing the rest in FIFO order.
 *
 * @param concurrency - Maximum number of tasks in flight simultaneously.
 * @returns A `run(task)` function resolving with each task's result.
 */
export function createConcurrencyLimiter(concurrency: number) {
  const active = new Set<symbol>()
  const waiting: ((slot: symbol) => void)[] = []

  function claimSlot(): symbol {
    const slot = Symbol()
    active.add(slot)
    return slot
  }

  function releaseSlot(slot: symbol): void {
    const next = waiting.shift()
    // Hand off the same slot before another submission can claim it.
    if (next) next(slot)
    else active.delete(slot)
  }

  return async function run<TOutput>(
    task: () => Promise<TOutput>
  ): Promise<TOutput> {
    const slot =
      active.size >= concurrency
        ? await new Promise<symbol>((resolve) => waiting.push(resolve))
        : claimSlot()
    try {
      return await task()
    } finally {
      releaseSlot(slot)
    }
  }
}
