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
  let nextIndex = 0

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex
      nextIndex += 1
      results[currentIndex] = await worker(items[currentIndex], currentIndex)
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
  let activeCount = 0
  const waiting: (() => void)[] = []

  return async function run<TOutput>(
    task: () => Promise<TOutput>
  ): Promise<TOutput> {
    if (activeCount >= concurrency) {
      await new Promise<void>((resolve) => waiting.push(resolve))
    }
    activeCount += 1
    try {
      return await task()
    } finally {
      activeCount -= 1
      waiting.shift()?.()
    }
  }
}
