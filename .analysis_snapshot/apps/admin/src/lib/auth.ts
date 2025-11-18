/**
 * F006: Client-side auth helpers for admin app
 */

const SESSION_TOKEN_KEY = 'admin_session_token'

export function getSessionToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(SESSION_TOKEN_KEY)
}

export function setSessionToken(token: string) {
  if (typeof window === 'undefined') return
  localStorage.setItem(SESSION_TOKEN_KEY, token)
}

export function clearSessionToken() {
  if (typeof window === 'undefined') return
  localStorage.removeItem(SESSION_TOKEN_KEY)
}

