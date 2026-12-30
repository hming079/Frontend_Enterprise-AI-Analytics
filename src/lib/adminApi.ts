import { apiJson } from './api'
import { columnTitle } from './format'

const send = <T>(method: string, path: string, body?: unknown) =>
  apiJson<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) })

export type Term = {
  id: number
  term: string
  canonical_name: string | null
  aliases: string[]
  description: string | null
  table_name: string | null
  column_name: string | null
  expression: string | null
  is_active: boolean
  updated_at: string
  updated_by: string | null
}
export type TermInput = Omit<Term, 'id' | 'updated_at' | 'updated_by'>
export type ImportResult = { created: number; errors: { line: number; term: string; message: string }[] }

export const glossaryApi = {
  list: () => apiJson<Term[]>('/api/glossary'),
  columns: () => apiJson<Record<string, string[]>>('/api/glossary/columns'),
  save: (body: TermInput, id?: number) => send<{ id: number }>(id ? 'PUT' : 'POST', `/api/glossary${id ? `/${id}` : ''}`, body),
  remove: (id: number) => send<null>('DELETE', `/api/glossary/${id}`),
  import: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return apiJson<ImportResult>('/api/glossary/import', { method: 'POST', body })
  },
}

export type Source = {
  id: number
  name: string
  host: string | null
  port: number | null
  database: string
  schema: string
  username: string | null
  ssl_mode: string
  has_password: boolean
  is_active: boolean
  from_environment: boolean
  last_synced_at: string | null
}
export type SourceInput = {
  name: string
  host: string
  port: number
  database: string
  schema: string
  username: string
  password: string
  ssl_mode: string
  source_id: number | null
}
export type ConnectionReport = { message: string; server_version: string; tables: string[]; store_tables: string[]; warnings: string[] }

export const sourceApi = {
  get: () => apiJson<{ connected: boolean; error: string | null; sources: Source[] }>('/api/admin/datasource'),
  test: (body: SourceInput) => send<ConnectionReport>('POST', '/api/admin/datasource/test', body),
  save: (body: SourceInput) => send<ConnectionReport>('PUT', '/api/admin/datasource', body),
  activate: (id: number) => send<ConnectionReport>('POST', `/api/admin/datasource/${id}/activate`),
}

export type MetadataColumn = {
  name: string
  data_type: string | null
  display_name: string | null
  description: string | null
  is_primary_key: boolean
  is_active: boolean
  is_sensitive: boolean
  is_present: boolean
}
export type MetadataTable = {
  name: string
  display_name: string | null
  description: string | null
  is_active: boolean
  is_present: boolean
  scope_column: string | null
  columns: MetadataColumn[]
}

export const metadataApi = {
  get: () => apiJson<{ source: string; schema: string; last_synced_at: string | null; tables: MetadataTable[] }>('/api/admin/metadata'),
  save: (tables: MetadataTable[]) => send<{ status: string }>('PUT', '/api/admin/metadata', { tables }),
  sync: () => send<{ tables: number; added: number; missing: number }>('POST', '/api/admin/metadata/sync'),
}

export type RoleCode = 'STAFF' | 'MANAGER' | 'ADMIN'
export const roleNames: Record<RoleCode, string> = { STAFF: 'Business User', MANAGER: 'Business Manager', ADMIN: 'System Administrator' }
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'DISABLED'
export type Account = {
  user_id: number
  username: string
  full_name: string
  email: string | null
  department: string | null
  requested_store: string | null
  role: RoleCode
  status: AccountStatus
  reject_reason: string | null
  last_login_at: string | null
  created_at: string
  daily_token_limit: number | null
  security_level: number
  has_sales_access: boolean
  all_stores: boolean
  store_ids: number[]
  manage_store_ids: number[]
}
export type AccessInput = Pick<Account, 'role' | 'security_level' | 'all_stores' | 'store_ids' | 'manage_store_ids'>
export type StoreOption = { store_id: number; store_name: string }
export type RoleMatrix = {
  features: { key: string; name: string; group: string; roles: Record<RoleCode, boolean> }[]
  tables: string[]
  sensitive_columns: string[]
  data: Record<RoleCode, { aggregate_only: string[]; sensitive_columns: string[] }>
}

const query = (values: Record<string, string | number>) => {
  const params = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => { if (value !== '') params.set(key, String(value)) })
  return params.toString()
}

export const usersApi = {
  list: (filters: { search: string; role: string; status: string; page: number; page_size: number }) =>
    apiJson<{ items: Account[]; total: number; pending: number }>(`/api/admin/users?${query(filters)}`),
  stores: () => apiJson<StoreOption[]>('/api/admin/stores'),
  approve: (id: number, body: AccessInput) => send<{ message: string; email_sent: boolean }>('POST', `/api/admin/users/${id}/approve`, body),
  reject: (id: number, reason: string) => send<{ message: string; email_sent: boolean }>('POST', `/api/admin/users/${id}/reject`, { reason }),
  update: (id: number, body: AccessInput & { department: string | null; daily_token_limit: number | null }) => send<{ message: string }>('PUT', `/api/admin/users/${id}`, body),
  lock: (id: number, lock: boolean) => send<{ message: string }>('POST', `/api/admin/users/${id}/${lock ? 'lock' : 'unlock'}`),
  roles: () => apiJson<RoleMatrix>('/api/admin/roles'),
  saveRole: (role: RoleCode, body: { features: Record<string, boolean>; aggregate_only: string[]; sensitive_columns: string[] }) =>
    send<RoleMatrix>('PUT', `/api/admin/roles/${role}`, body),
}

export type RangeName = 'today' | '7d' | '30d'
export const ranges = [['today', 'Today'], ['7d', '7 days'], ['30d', '30 days']] as const
export type Overview = {
  users: { total: number; active: number; pending: number }
  queries_today: number
  sql: { total: number; answered: number; failed: number; denied: number; corrected: number; average_ms: number | null; success_rate: number | null; self_correction_rate: number | null }
  tokens: number
  cost_usd: number | string | null
  unpriced_calls: number
  daily: { date: string; text_to_sql: number; rag: number; logins: number; tokens: number }[]
  recent: { log_id: number; created_at: string; action: string; status: string; username: string | null }[]
}
export type ServiceHealth = { name: string; status: 'up' | 'down' | 'off'; detail: string | null; latency_ms: number | null }
export type AuditEntry = {
  log_id: number
  created_at: string
  action: string
  resource_type: string
  resource_id: string | null
  status: string
  ip_address: string | null
  latency_ms: number | null
  tokens: number | null
  details: Record<string, unknown> | null
  username: string | null
  full_name: string | null
}
type Usage = { calls: number; prompt_tokens: number; completion_tokens: number; cost_usd: number | string | null; unpriced_calls: number; errors: number; average_ms: number | null }
export type UsageReport = {
  totals: Usage
  by_model: (Usage & { module: string; provider: string; model: string })[]
  by_user: (Usage & { username: string })[]
  system: { total_queries: number; documents_indexed: number; documents: number; chunks: number; sql_accuracy: { value: number; cases: number; completed_at: string } | null }
}

export const monitorApi = {
  overview: (range: RangeName) => apiJson<Overview>(`/api/admin/stats?range=${range}`),
  health: () => apiJson<ServiceHealth[]>('/api/admin/health'),
  usage: (range: RangeName) => apiJson<UsageReport>(`/api/admin/usage?range=${range}`),
  audit: (filters: { search: string; action: string; status: string; from: string; to: string; page: number; page_size: number }) =>
    apiJson<{ items: AuditEntry[]; total: number; actions: string[]; statuses: string[] }>(`/api/admin/audit-logs?${query(filters)}`),
}

/** A cost with a missing price is shown as unknown, never as $0. */
export function costText(cost: number | string | null, unpriced: number): string {
  if (cost === null) return unpriced ? 'No price set' : 'No usage'
  const text = `$${Number(cost).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
  return unpriced ? `${text} + ${unpriced} calls without a price` : text
}

export type ModuleName = 'text_to_sql' | 'rag'
export type Provider = {
  name: string
  label: string
  masked_key: string | null
  key_source: 'settings' | 'environment' | null
  error: string | null
  input_price: number | string | null
  output_price: number | string | null
  embedding_price: number | string | null
  default_model: string
}
export type Settings = {
  providers: Provider[]
  models: Record<ModuleName, { provider: string; model: string; source: 'settings' | 'benchmark' | 'environment'; options: string[] }>
  daily_token_limit: number | null
  email_configured: boolean
}
type ModelChoice = { provider: string; model: string } | null

export const settingsApi = {
  get: () => apiJson<Settings>('/api/admin/settings'),
  save: (body: Record<ModuleName, ModelChoice> & { daily_token_limit: number | null }) => send<Settings>('PUT', '/api/admin/settings', body),
  test: (name: string, body: { api_key: string | null; model: string | null }) => send<{ message: string }>('POST', `/api/admin/settings/providers/${name}/test`, body),
  saveProvider: (name: string, body: { api_key: string | null; model: string | null; input_price: number | null; output_price: number | null; embedding_price: number | null }) =>
    send<Settings>('PUT', `/api/admin/settings/providers/${name}`, body),
  removeKey: (name: string) => send<Settings>('DELETE', `/api/admin/settings/providers/${name}/key`),
}

const actionNames: Record<string, string> = {
  SQL_QUERY: 'Data question', RAG_QUERY_SUCCESS: 'Document question', RAG_QUERY_NO_ANSWER: 'Document question without an answer',
  RAG_QUERY_FAILED: 'Document question failed', RAG_QUERY_DENIED: 'Document question refused', LOGIN_SUCCESS: 'Sign-in', LOGIN_FAILED: 'Failed sign-in',
  GRAPH_EXTRACT: 'Graph relations read by AI', GRAPH_REVIEW: 'Graph relations reviewed',
  LLM_KEY_ROTATE: 'LLM key replaced', LLM_KEY_REMOVE: 'LLM key removed',
}
export const actionName = (action: string) => actionNames[action] ?? columnTitle(action.toLowerCase())
