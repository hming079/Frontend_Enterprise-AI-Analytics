export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

export type LoginResponse = {
  access_token: string
  token_type: 'bearer'
  expires_in: number
  user_id: number
  username: string
  full_name: string
  role: string
}

export type CurrentUser = {
  user_id: number
  username: string
  full_name: string
  email: string | null
  role: string
  security_level: number
  read_store_scopes: string[]
  manage_store_scopes: string[]
  permissions: string[]
  is_admin: boolean
}

const TOKEN_KEY = 'access_token'

export function getStoredToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY)
}

export function storeToken(token: string): void {
  sessionStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  sessionStorage.removeItem(TOKEN_KEY)
}

function expireSession(): void {
  clearToken()
  window.dispatchEvent(new Event('auth:unauthorized'))
}

export async function apiFetch(path: string, init: RequestInit = {}, token = getStoredToken()): Promise<Response> {
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers })
  if (response.status === 401) expireSession()
  return response
}

export async function checkApiHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/health`)
    return response.ok
  } catch {
    return false
  }
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error?.message || payload?.detail || 'Login failed.')
  }
  return payload as LoginResponse
}

export async function getCurrentUser(token: string): Promise<CurrentUser> {
  const response = await apiFetch('/api/v1/auth/me', {}, token)
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error?.message || payload?.detail || 'Could not load the signed-in user.')
  }
  return payload as CurrentUser
}
