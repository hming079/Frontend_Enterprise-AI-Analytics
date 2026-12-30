export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

export type UserRole = 'user' | 'manager' | 'admin'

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
  department: string | null
  last_login_at: string | null
  created_at: string | null
  role: string
  security_level: number
  read_store_scopes: string[]
  manage_store_scopes: string[]
  permissions: string[]
  /** Rights on sales data: text_to_sql, dashboard, dashboard_export, dashboard_global_pin */
  features: string[]
  is_admin: boolean
}

export type ConversationStatus = 'ACTIVE' | 'ARCHIVED'
export type ConversationSummary = {
  id: string
  user_id: number
  feature: 'rag' | 'text_sql'
  kb_name?: string | null
  title: string
  status: ConversationStatus
  created_at: string
  updated_at: string
  turn_count?: number
  last_question?: string | null
}
export type ConversationMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  rag_history_id?: number | null
  query_execution_id?: string | null
  feedback?: 'HELPFUL' | 'UNHELPFUL' | 'NONE' | null
  metadata?: Record<string, unknown>
  created_at: string
}
export type ConversationDetail = { conversation: ConversationSummary; messages: ConversationMessage[] }

function conversationApi(feature: 'rag' | 'text_sql') {
  const root = feature === 'rag' ? '/api/v1/rag/conversations' : '/api/conversations'
  return {
    list: (status: ConversationStatus | null = 'ACTIVE') => apiJson<ConversationSummary[]>(`${root}${status ? `?status=${status}&limit=100` : '?limit=100'}`),
    get: (id: string) => apiJson<ConversationDetail>(`${root}/${encodeURIComponent(id)}`),
    rename: (id: string, title: string) => apiJson<ConversationSummary>(`${root}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ title }) }),
    setStatus: (id: string, status: ConversationStatus) => apiJson<ConversationSummary>(`${root}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    delete: (id: string) => apiJson<void>(`${root}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  }
}

export const ragConversationsApi = conversationApi('rag')
export const sqlConversationsApi = conversationApi('text_sql')

export const ragApi = {
  knowledgeBases: () => apiJson<Array<{ kb_name?: string; name?: string; description?: string }>>('/api/v1/kb'),
  documents: (kbName?: string) => apiJson<Array<Record<string, unknown>>>(`/api/v1/documents${kbName ? `?kb_name=${encodeURIComponent(kbName)}` : ''}`),
  query: <T>(body: { question: string; kb_name: string | null; rag_mode: 'graph_rag' | 'hybrid_rag'; conversation_id: string | null }) =>
    apiJson<T>('/api/v1/query/rag', { method: 'POST', body: JSON.stringify(body) }),
  feedback: (historyId: number, feedback: 'HELPFUL' | 'UNHELPFUL' | 'NONE') =>
    apiJson<{ status: string }>(`/api/v1/rag/history/${historyId}/feedback`, { method: 'POST', body: JSON.stringify({ feedback }) }),
  source: (chunkId: string) => apiBlob(`/api/v1/sources/${encodeURIComponent(chunkId)}/file`),
}

export const textSqlApi = {
  query: <T>(body: { question: string; mode: 'single'; conversation_id: string | null }, signal?: AbortSignal) =>
    apiJson<T>('/api/query', { method: 'POST', body: JSON.stringify(body), signal }),
}

const TOKEN_KEY = 'access_token'

export function getStoredToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY)
}

/** "Remember me" keeps the token after the browser closes; otherwise it ends with the tab. */
export function storeToken(token: string, remember = localStorage.getItem(TOKEN_KEY) !== null): void {
  clearToken()
  ;(remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  sessionStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(TOKEN_KEY)
}

function expireSession(): void {
  clearToken()
  window.dispatchEvent(new Event('auth:unauthorized'))
}

const UNREACHABLE = 'The server cannot be reached. Check your connection, or try again in a minute.'

async function send(path: string, init: RequestInit): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}${path}`, init).catch(error => {
    // A cancelled request is no failure. Browsers word every other one differently.
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new Error(UNREACHABLE)
  })
  // The web server answers for an API that is down; the API's own errors are always JSON.
  if (response.status >= 502 && !response.headers.get('content-type')?.includes('json')) throw new Error(UNREACHABLE)
  return response
}

export async function apiFetch(path: string, init: RequestInit = {}, token = getStoredToken()): Promise<Response> {
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const response = await send(path, { ...init, headers })
  if (response.status === 401) expireSession()
  return response
}

export async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, init)
  const payload = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const body = payload?.error ?? payload
    throw new Error(body?.message || body?.detail || `Request failed (${response.status})`)
  }
  return payload as T
}

export async function apiBlob(path: string): Promise<Blob> {
  const response = await apiFetch(path)
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    const body = payload?.error ?? payload
    throw new Error(body?.message || body?.detail || `Request failed (${response.status})`)
  }
  return response.blob()
}

export async function checkApiHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/health`)
    return response.ok
  } catch {
    return false
  }
}

export async function login(username: string, password: string, remember: boolean): Promise<LoginResponse> {
  const response = await send('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, remember }),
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

type Message = { message: string }
const post = <T>(path: string, body: unknown) => apiJson<T>(`/api/v1/auth${path}`, { method: 'POST', body: JSON.stringify(body) })

export type Registration = {
  email: string
  code: string
  username: string
  password: string
  full_name: string
  department: string | null
  requested_store: string | null
}

export const accountApi = {
  requestRegistrationCode: (email: string) => post<Message>('/register/request-otp', { email }),
  verifyRegistrationCode: (email: string, code: string) => post<Message>('/register/verify-otp', { email, code }),
  register: (body: Registration) => post<Message>('/register', body),
  forgotPassword: (email: string) => post<Message>('/password/forgot', { email }),
  resetPassword: (email: string, code: string, newPassword: string) =>
    post<Message>('/password/reset', { email, code, new_password: newPassword }),
  changePassword: (currentPassword: string, newPassword: string) =>
    post<Message & { access_token: string }>('/password/change', { current_password: currentPassword, new_password: newPassword }),
  updateProfile: (fullName: string, department: string) =>
    apiJson<CurrentUser>('/api/v1/auth/me', { method: 'PATCH', body: JSON.stringify({ full_name: fullName, department: department || null }) }),
}
