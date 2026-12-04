import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { apiRequest, isApiEnabled } from '@/utils/api'
import { adminLoginSchema, changePasswordSchema } from '@/utils/validation'

const SESSION_STORAGE_KEY = 'sakpore_admin_session_v1'
const ACCOUNTS_STORAGE_KEY = 'sakpore_admin_accounts_v1'
const LOCKOUT_STORAGE_KEY = 'sakpore_admin_lockout_v1'

const SESSION_TTL_MS = 4 * 60 * 60 * 1000 // 4 hours
const MAX_FAILED_ATTEMPTS = 5
const LOCKOUT_DURATION_MS = 60 * 1000 // 60 seconds

export async function hashPassword(password, salt = 'SAKPORE_SMKN2_PKL') {
  const payload = `${salt}::${password}`
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(payload)
    const digest = await window.crypto.subtle.digest('SHA-256', encoded)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  let h1 = 2166136261
  let h2 = 33554467
  for (let i = 0; i < payload.length; i += 1) {
    const c = payload.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 16777619)
    h2 = Math.imul(h2 ^ (c + i), 16777619)
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
}

async function getDefaultAccounts() {
  return [
    {
      id: 'adm-1',
      username: 'admin@sakpore.sch.id',
      aliases: ['admin'],
      name: 'Admin Business Center',
      role: 'super_admin',
      passwordHash: await hashPassword('Sakpore@2026'),
    },
    {
      id: 'adm-2',
      username: 'kasir@sakpore.sch.id',
      aliases: ['kasir'],
      name: 'Kasir Swalayan SMKN 2',
      role: 'admin',
      passwordHash: await hashPassword('KasirSmk2#26'),
    },
  ]
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export const useAuthStore = defineStore('auth', () => {
  const session = ref(loadJson(SESSION_STORAGE_KEY, null))
  const lockoutState = ref(
    loadJson(LOCKOUT_STORAGE_KEY, { failedAttempts: 0, lockedUntil: 0 })
  )

  const isSessionValid = computed(() => {
    if (!session.value || !session.value.token || !session.value.expiresAt) return false
    if (!['admin', 'super_admin'].includes(session.value.role)) return false
    return Date.now() < Number(session.value.expiresAt)
  })

  const isAuthenticated = computed(() => isSessionValid.value)
  const currentAdmin = computed(() => (isSessionValid.value ? session.value : null))

  const lockoutRemainingSeconds = computed(() => {
    const diff = Number(lockoutState.value.lockedUntil || 0) - Date.now()
    return diff > 0 ? Math.ceil(diff / 1000) : 0
  })

  function persistSession(next) {
    session.value = next
    try {
      if (next) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next))
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY)
      }
    } catch {
      // Ignore storage error
    }
  }

  function persistLockout(next) {
    lockoutState.value = next
    try {
      localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage error
    }
  }

  async function loadAccounts() {
    const stored = loadJson(ACCOUNTS_STORAGE_KEY, null)
    if (stored && Array.isArray(stored) && stored.length > 0) {
      return stored
    }
    const defaults = await getDefaultAccounts()
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(defaults))
    } catch {
      // Ignore
    }
    return defaults
  }

  function validateSessionOrLogout() {
    if (!isSessionValid.value && session.value !== null) {
      persistSession(null)
      return false
    }
    return isSessionValid.value
  }

  async function verifySessionWithServer() {
    if (!validateSessionOrLogout()) return false
    if (!isApiEnabled()) return true
    try {
      await apiRequest('/auth/me')
      return true
    } catch (err) {
      if (err?.status === 401) {
        persistSession(null)
        return false
      }
      return true
    }
  }

  async function login(rawInput) {
    const now = Date.now()
    if (lockoutState.value.lockedUntil && now < lockoutState.value.lockedUntil) {
      const waitSec = Math.ceil((lockoutState.value.lockedUntil - now) / 1000)
      return {
        ok: false,
        locked: true,
        errors: {},
        message: `Terlalu banyak percobaan gagal. Coba lagi dalam ${waitSec} detik.`,
      }
    }

    const parsed = adminLoginSchema.safeParse(rawInput)
    if (!parsed.success) {
      const errors = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || 'general')
        if (!errors[key]) errors[key] = issue.message
      }
      return {
        ok: false,
        errors,
        message: parsed.error.issues[0]?.message || 'Format login tidak valid.',
      }
    }

    const { username, password } = parsed.data

    // Use real MySQL/PHP auth API when running on HTTP server
    if (isApiEnabled()) {
      try {
        const data = await apiRequest('/auth/login', {
          method: 'POST',
          body: { username, password },
          token: null,
        })
        persistLockout({ failedAttempts: 0, lockedUntil: 0 })
        persistSession(data.session)
        return {
          ok: true,
          session: data.session,
          message: data.message || `Selamat datang, ${data.session.name}!`,
        }
      } catch (err) {
        const errData = err.data || {}
        if (errData.locked && errData.lockedUntil) {
          persistLockout({ failedAttempts: 0, lockedUntil: Number(errData.lockedUntil) })
        } else if (errData.failedAttempts) {
          persistLockout({ failedAttempts: Number(errData.failedAttempts), lockedUntil: 0 })
        }
        return {
          ok: false,
          locked: Boolean(errData.locked),
          errors: { password: err.message },
          message: err.message,
        }
      }
    }

    // Offline / Vitest local auth fallback
    const accounts = await loadAccounts()
    const account = accounts.find(
      (a) => a.username === username || (a.aliases && a.aliases.includes(username))
    )
    const inputHash = await hashPassword(password)

    if (!account || account.passwordHash !== inputHash) {
      const nextAttempts = (lockoutState.value.failedAttempts || 0) + 1
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        persistLockout({
          failedAttempts: 0,
          lockedUntil: Date.now() + LOCKOUT_DURATION_MS,
        })
        return {
          ok: false,
          locked: true,
          errors: { password: 'Akun dikunci sementara 60 detik karena 5 kali gagal login.' },
          message: 'Terlalu banyak percobaan gagal (5×). Login dikunci selama 60 detik.',
        }
      }
      persistLockout({ failedAttempts: nextAttempts, lockedUntil: 0 })
      const remaining = MAX_FAILED_ATTEMPTS - nextAttempts
      return {
        ok: false,
        errors: {
          password: `Username atau password salah. Sisa percobaan: ${remaining}×.`,
        },
        message: `Username atau password admin tidak sesuai (sisa ${remaining} percobaan).`,
      }
    }

    persistLockout({ failedAttempts: 0, lockedUntil: 0 })
    const randomToken =
      typeof window !== 'undefined' && window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : `tok-${Date.now()}-${Math.random().toString(36).slice(2)}`

    const nextSession = {
      id: account.id,
      username: account.username,
      name: account.name,
      role: account.role,
      token: randomToken,
      issuedAt: now,
      expiresAt: now + SESSION_TTL_MS,
    }
    persistSession(nextSession)

    return {
      ok: true,
      session: nextSession,
      message: `Selamat datang, ${account.name}!`,
    }
  }

  async function changePassword(rawInput) {
    if (!validateSessionOrLogout()) {
      return { ok: false, errors: {}, message: 'Sesi admin berakhir. Silakan login ulang.' }
    }

    const parsed = changePasswordSchema.safeParse(rawInput)
    if (!parsed.success) {
      const errors = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || 'general')
        if (!errors[key]) errors[key] = issue.message
      }
      return {
        ok: false,
        errors,
        message: parsed.error.issues[0]?.message || 'Data ganti password tidak valid.',
      }
    }

    if (isApiEnabled()) {
      try {
        const res = await apiRequest('/auth/change-password', {
          method: 'POST',
          body: parsed.data,
        })
        return { ok: true, message: res.message }
      } catch (err) {
        return {
          ok: false,
          errors: err.data?.errors || {},
          message: err.message,
        }
      }
    }

    const accounts = await loadAccounts()
    const idx = accounts.findIndex((a) => a.id === session.value.id)
    if (idx === -1) {
      return { ok: false, errors: {}, message: 'Akun admin tidak ditemukan.' }
    }

    const currentHash = await hashPassword(parsed.data.currentPassword)
    if (accounts[idx].passwordHash !== currentHash) {
      return {
        ok: false,
        errors: { currentPassword: 'Password saat ini salah.' },
        message: 'Password saat ini tidak sesuai.',
      }
    }

    accounts[idx].passwordHash = await hashPassword(parsed.data.newPassword)
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts))
    } catch {
      // Ignore
    }

    return { ok: true, message: 'Password admin berhasil diperbarui dengan enkripsi SHA-256.' }
  }

  function logout() {
    if (isApiEnabled() && session.value?.token) {
      apiRequest('/auth/logout', { method: 'POST', token: session.value.token }).catch(() => {})
    }
    persistSession(null)
  }

  return {
    session,
    isAuthenticated,
    currentAdmin,
    lockoutState,
    lockoutRemainingSeconds,
    login,
    logout,
    changePassword,
    validateSessionOrLogout,
    verifySessionWithServer,
  }
})
