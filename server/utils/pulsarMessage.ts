export interface PulsarParsedMessage {
  messageId: string | null
  publishTime: string | null
  eventTime: string | null
  producerName: string | null
  key: string | null
  sequenceId: string | null
  redeliveryCount: string | null
  properties: Record<string, string>
  payload: string
  _meta: Record<string, string>
}

export async function parsePulsarMessageResponse(response: Response): Promise<PulsarParsedMessage> {
  const meta: Record<string, string> = {}
  const properties: Record<string, string> = {}

  response.headers.forEach((value, key) => {
    const lower = key.toLowerCase()
    if (lower.startsWith('x-pulsar-property-')) {
      properties[key.substring('x-pulsar-property-'.length)] = value
    } else if (lower.startsWith('x-pulsar-')) {
      meta[key.substring('x-pulsar-'.length)] = value
    }
  })

  const rawBody = await response.text()
  const payload = extractPayload(rawBody)

  // Extract properties from binary header if none came from HTTP headers
  if (Object.keys(properties).length === 0) {
    const jsonIdx = findPayloadStart(rawBody)
    if (jsonIdx > 0) {
      extractBinaryProperties(rawBody.substring(0, jsonIdx), properties)
    }
  }

  return {
    messageId: meta['Message-Id'] || meta['message-id'] || null,
    publishTime: meta['publish-time'] || null,
    eventTime: meta['event-time'] || null,
    producerName: meta['producer-name'] || null,
    key: meta['key'] || meta['partition-key'] || null,
    sequenceId: meta['sequence-id'] || null,
    redeliveryCount: meta['redelivery-count'] || null,
    properties,
    payload,
    _meta: meta,
  }
}

function findPayloadStart(raw: string): number {
  const jsonStart = raw.indexOf('{')
  const jsonArrayStart = raw.indexOf('[')
  let best = -1
  if (jsonStart >= 0) best = jsonStart
  if (jsonArrayStart >= 0 && (best < 0 || jsonArrayStart < best)) best = jsonArrayStart
  return best
}

function extractPayload(raw: string): string {
  const bestStart = findPayloadStart(raw)

  if (bestStart >= 0) {
    const candidate = raw.substring(bestStart)
    try { JSON.parse(candidate); return candidate } catch {}

    // Match balanced braces/brackets
    let depth = 0, end = -1
    const open = candidate[0]
    const close = open === '{' ? '}' : ']'
    let inString = false, escape = false

    for (let i = 0; i < candidate.length; i++) {
      const c = candidate[i]
      if (escape) { escape = false; continue }
      if (c === '\\' && inString) { escape = true; continue }
      if (c === '"') { inString = !inString; continue }
      if (inString) continue
      if (c === open) depth++
      else if (c === close) {
        depth--
        if (depth === 0) { end = i; break }
      }
    }

    if (end >= 0) {
      const extracted = candidate.substring(0, end + 1)
      try { JSON.parse(extracted); return extracted } catch {}
    }
    return candidate
  }

  // Check for XML
  const xmlStart = raw.indexOf('<')
  if (xmlStart >= 0 && raw.indexOf('>') > xmlStart) {
    return raw.substring(xmlStart)
  }

  // Strip leading non-printable chars
  let start = 0
  while (start < raw.length) {
    const code = raw.charCodeAt(start)
    if (code >= 32 || code === 9 || code === 10 || code === 13) break
    start++
  }
  return start > 0 ? raw.substring(start).trim() : raw.trim()
}

function extractBinaryProperties(header: string, properties: Record<string, string>) {
  // Pulsar embeds properties as readable strings between binary bytes
  const segments = header
    .split(/[\x00-\x1f]+/)
    .filter(s => s.length > 1 && /^[\x20-\x7e]+$/.test(s))

  for (let i = 0; i < segments.length - 1; i += 2) {
    const key = segments[i]
    const val = segments[i + 1]
    if (key && val && /^[a-zA-Z]/.test(key)) {
      properties[key] = val
    }
  }
}
