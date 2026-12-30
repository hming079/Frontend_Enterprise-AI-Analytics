import { apiJson } from './api'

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
