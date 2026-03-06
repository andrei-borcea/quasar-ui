const STORAGE_KEY = 'quasar-pulsar-connection'

interface PulsarConnection {
  url: string
  token: string
  name: string
}

const connection = ref<PulsarConnection | null>(null)
const authenticated = ref(false)

// Load from localStorage on init
if (import.meta.client) {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      const parsed = JSON.parse(stored)
      connection.value = parsed
      authenticated.value = true
    }
  } catch { /* ignore */ }
}

export function usePulsarAuth() {
  function connect(url: string, token: string, name: string) {
    const conn: PulsarConnection = { url, token, name }
    connection.value = conn
    authenticated.value = true
    if (import.meta.client) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(conn))
    }
  }

  function disconnect() {
    connection.value = null
    authenticated.value = false
    if (import.meta.client) {
      localStorage.removeItem(STORAGE_KEY)
    }
  }

  function getToken(): string {
    return connection.value?.token || ''
  }

  function getUrl(): string {
    return connection.value?.url || ''
  }

  function getName(): string {
    return connection.value?.name || ''
  }

  return {
    connection: readonly(connection),
    authenticated: readonly(authenticated),
    connect,
    disconnect,
    getToken,
    getUrl,
    getName,
  }
}
