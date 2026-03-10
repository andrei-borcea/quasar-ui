interface CacheEntry {
  body: any
  status: number
  contentType: string | null
  expiresAt: number
}

const cache = new Map<string, CacheEntry>()
const DEFAULT_TTL = 5_000 // 5 seconds

// In-flight deduplication: if the same key is already being fetched, reuse the promise
const inflight = new Map<string, Promise<CacheEntry>>()

// Cleanup stale entries periodically
let cleanupTimer: ReturnType<typeof setInterval> | null = null
if (!cleanupTimer) {
  cleanupTimer = setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of cache) {
      if (now > entry.expiresAt) cache.delete(key)
    }
  }, 30_000)
}

export function getCachedResponse(key: string): CacheEntry | null {
  const entry = cache.get(key)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    cache.delete(key)
    return null
  }
  return entry
}

export function setCachedResponse(key: string, body: any, status: number, contentType: string | null, ttl = DEFAULT_TTL) {
  cache.set(key, {
    body,
    status,
    contentType,
    expiresAt: Date.now() + ttl,
  })
}

export function getInflight(key: string): Promise<CacheEntry> | null {
  return inflight.get(key) ?? null
}

export function setInflight(key: string, promise: Promise<CacheEntry>) {
  inflight.set(key, promise)
  promise.finally(() => inflight.delete(key))
}

export function invalidateCache(pattern?: string) {
  if (!pattern) {
    cache.clear()
    return
  }
  for (const key of cache.keys()) {
    if (key.includes(pattern)) cache.delete(key)
  }
}

export function getCacheKey(path: string, pulsarUrl: string | undefined): string {
  return `${pulsarUrl || 'default'}::${path}`
}
