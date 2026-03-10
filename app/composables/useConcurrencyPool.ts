/**
 * Limits concurrent async operations to avoid overwhelming the Pulsar admin API.
 * Usage:
 *   const pool = useConcurrencyPool(20)
 *   await pool.run(() => fetchSomething())
 *   // or batch:
 *   await pool.all(items.map(item => () => fetchItem(item)))
 */
export function useConcurrencyPool(limit = 20) {
  let running = 0
  const queue: Array<() => void> = []

  function next() {
    if (queue.length > 0 && running < limit) {
      const resolve = queue.shift()!
      resolve()
    }
  }

  async function run<T>(fn: () => Promise<T>): Promise<T> {
    if (running >= limit) {
      await new Promise<void>((resolve) => queue.push(resolve))
    }
    running++
    try {
      return await fn()
    } finally {
      running--
      next()
    }
  }

  async function all<T>(fns: Array<() => Promise<T>>): Promise<PromiseSettledResult<T>[]> {
    return Promise.allSettled(fns.map(fn => run(fn)))
  }

  return { run, all }
}
