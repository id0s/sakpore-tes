const SESSION_STORAGE_KEY = 'sakpore_admin_session_v1'

export function isApiEnabled() {
  if (typeof window === 'undefined') return false
  // During Vitest runs, use local store logic unless fetch is explicitly mocked
  if (import.meta.env?.VITEST) return false
  return window.location?.protocol?.startsWith('http')
}

export function getStoredAdminToken() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed?.token || null
  } catch {
    return null
  }
}

export async function apiRequest(path, { method = 'GET', body = undefined, token = undefined } = {}) {
  const headers = {
    Accept: 'application/json',
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  const authToken = token !== undefined ? token : getStoredAdminToken()
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`
  }

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }

  if (!res.ok) {
    const err = new Error(data?.message || `HTTP ${res.status}`)
    err.status = res.status
    err.data = data
    throw err
  }
  return data
}
