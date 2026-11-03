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
