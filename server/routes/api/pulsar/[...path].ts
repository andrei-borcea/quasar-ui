export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const path = getRouterParam(event, 'path') || ''

  // Allow client to override the Pulsar URL via header
  const customUrl = getHeader(event, 'x-pulsar-url')
  const baseUrl = customUrl || config.pulsarApiUrl
  const target = `${baseUrl}/${path}`

  // Forward auth token if provided
  const token = getHeader(event, 'x-pulsar-token')
  if (token) {
    const headers = new Headers(event.headers)
    headers.set('Authorization', `Bearer ${token}`)
    headers.delete('x-pulsar-token')
    headers.delete('x-pulsar-url')
    event.headers = headers
  }

  return proxyRequest(event, target)
})
