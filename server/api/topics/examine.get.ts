export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const query = getQuery(event)
  const { tenant, namespace, topic, position, index } = query as Record<string, string>

  if (!tenant || !namespace || !topic) {
    throw createError({ statusCode: 400, message: 'Missing required query params: tenant, namespace, topic' })
  }

  const params = new URLSearchParams({
    initialPosition: position || 'latest',
    messagePosition: index || '1'
  })

  const url = `${config.pulsarApiUrl}/admin/v2/persistent/${tenant}/${namespace}/${topic}/examinemessage?${params}`
  const response = await fetch(url, { headers: { 'Accept': '*/*' } })

  if (!response.ok) {
    throw createError({ statusCode: response.status, message: `Pulsar: ${response.statusText}` })
  }

  return parsePulsarMessageResponse(response)
})
