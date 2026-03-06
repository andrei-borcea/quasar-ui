export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const query = getQuery(event)
  const { tenant, namespace, topic, ledgerId, entryId } = query as Record<string, string>

  if (!tenant || !namespace || !topic || !ledgerId || !entryId) {
    throw createError({ statusCode: 400, message: 'Missing required query params: tenant, namespace, topic, ledgerId, entryId' })
  }

  const url = `${config.pulsarApiUrl}/admin/v2/persistent/${tenant}/${namespace}/${topic}/ledger/${ledgerId}/entry/${entryId}`
  const response = await fetch(url, { headers: { 'Accept': '*/*' } })

  if (!response.ok) {
    throw createError({ statusCode: response.status, message: `Pulsar: ${response.statusText}` })
  }

  return parsePulsarMessageResponse(response)
})
