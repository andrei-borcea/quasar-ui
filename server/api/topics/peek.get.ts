export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const query = getQuery(event)
  const { tenant, namespace, topic, subscription, position } = query as Record<string, string>

  if (!tenant || !namespace || !topic || !subscription || !position) {
    throw createError({ statusCode: 400, message: 'Missing required query params: tenant, namespace, topic, subscription, position' })
  }

  const url = `${config.pulsarApiUrl}/admin/v2/persistent/${tenant}/${namespace}/${topic}/subscription/${subscription}/position/${position}`
  const response = await fetch(url, { headers: { 'Accept': '*/*' } })

  if (!response.ok) {
    throw createError({ statusCode: response.status, message: `Pulsar: ${response.statusText}` })
  }

  return parsePulsarMessageResponse(response)
})
