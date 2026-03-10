export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const path = getRouterParam(event, 'path') || ''
  const method = getMethod(event)

  // Allow client to override the Pulsar URL via header
  const customUrl = getHeader(event, 'x-pulsar-url')
  const baseUrl = customUrl || config.pulsarApiUrl

  // Build target URL with query string
  const queryString = getRequestURL(event).search
  const target = `${baseUrl}/${path}${queryString}`

  // Forward auth token if provided
  const token = getHeader(event, 'x-pulsar-token')

  // Only cache GET requests
  if (method === 'GET') {
    const cacheKey = getCacheKey(`${path}${queryString}`, customUrl)

    // Check cache first
    const cached = getCachedResponse(cacheKey)
    if (cached) {
      setResponseStatus(event, cached.status)
      if (cached.contentType) setResponseHeader(event, 'content-type', cached.contentType)
      setResponseHeader(event, 'x-cache', 'HIT')
      return cached.body
    }

    // Deduplicate in-flight requests for the same key
    const existing = getInflight(cacheKey)
    if (existing) {
      const entry = await existing
      setResponseStatus(event, entry.status)
      if (entry.contentType) setResponseHeader(event, 'content-type', entry.contentType)
      setResponseHeader(event, 'x-cache', 'HIT')
      return entry.body
    }

    // Fetch from Pulsar
    const fetchPromise = (async () => {
      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`

      const response = await fetch(target, { headers })
      const contentType = response.headers.get('content-type')
      let body: any
      const rawText = await response.text()

      // Parse JSON so that h3 can re-serialize it properly
      if (contentType?.includes('application/json')) {
        try {
          body = JSON.parse(rawText)
        } catch {
          // Some Pulsar endpoints (e.g. /health) return plain text with JSON content-type
          body = rawText
        }
      } else {
        body = rawText
      }

      const entry = { body, status: response.status, contentType, expiresAt: Date.now() + 5000 }

      // Cache successful responses
      if (response.ok) {
        setCachedResponse(cacheKey, body, response.status, contentType)
      }

      return entry
    })()

    setInflight(cacheKey, fetchPromise)

    const result = await fetchPromise
    setResponseStatus(event, result.status)
    if (result.contentType) setResponseHeader(event, 'content-type', result.contentType)
    setResponseHeader(event, 'x-cache', 'MISS')
    return result.body
  }

  // Non-GET requests: invalidate cache, then proxy through
  invalidateCache()

  if (token) {
    const headers = new Headers(event.headers)
    headers.set('Authorization', `Bearer ${token}`)
    headers.delete('x-pulsar-token')
    headers.delete('x-pulsar-url')
    ;(event as any).headers = headers
  }

  return proxyRequest(event, target)
})
