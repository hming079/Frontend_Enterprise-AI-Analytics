import { apiFetch, apiJson } from './api'

export type Row = Record<string, unknown>
export type ChartType = 'bar' | 'line' | 'pie' | 'kpi_card' | 'table'

export type ChartConfig = {
  type: 'bar' | 'line' | 'pie'
  x_axis: string
  x_labels?: string[]
  y_axis: string[]
  descending_time?: boolean
}

export type Kpis = {
  total_units_sold: number
  revenue: number | null
  transactions: number | null
  average_transaction_value: number | null
  stock_on_hand: number | null
}

export type Widget = {
  id: string
  title: string
  chart_type: 'bar' | 'line'
  label: string
  value: string
  period_applies: boolean
  rows: Row[]
  error: string | null
}

export type Pin = {
  pin_id: string
  title: string
  chart_type: ChartType
  question: string
  sql: string
  is_global: boolean
  can_unpin: boolean
  columns: string[]
  rows: Row[]
  chart: ChartConfig | null
  data_available: boolean
  error_message: string | null
}

export type LayoutItem = { id: string; hidden: boolean }

export type Dashboard = {
  store_ids: number[] | null
  kpis: Kpis | null
  previous: (Kpis & { from: string; to: string }) | null
  period: { from: string; to: string; first_date: string; last_date: string } | null
  unavailable_reason: string | null
  stores: { store_id: number; store_name: string }[]
  widgets: Widget[]
  layout: LayoutItem[]
  pinned_charts: Pin[]
}

export type DashboardFilters = { from: string; to: string; store: string }

export type HistoryEntry = {
  query_id: string
  question: string
  sql_query: string | null
  status: 'success' | 'corrected' | 'failed' | 'denied'
  row_count: number | null
  duration_ms: number | null
  error_message: string | null
  chart_type: ChartType | null
  created_at: string
  pinned: boolean
}

export type Paged<T> = { items: T[]; total: number; page: number; page_size: number }

function query(values: Record<string, string | number | null | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, String(value))
  const text = params.toString()
  return text ? `?${text}` : ''
}

export async function download(path: string, body: unknown): Promise<void> {
  const response = await apiFetch(path, { method: 'POST', body: JSON.stringify(body) })
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    throw new Error(payload?.error?.message || `Export failed (${response.status})`)
  }
  const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'report'
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

export const dashboardApi = {
  get: (filters?: DashboardFilters) =>
    apiJson<Dashboard>(`/api/dashboard${query({ from: filters?.from, to: filters?.to, store_id: filters?.store })}`),
  saveLayout: (widgets: LayoutItem[]) =>
    apiJson<{ status: string }>('/api/dashboard/layout', { method: 'PUT', body: JSON.stringify({ widgets }) }),
  pin: (body: { query_id: string; title: string; chart_type: ChartType; is_global: boolean }) =>
    apiJson<{ pin_id: string }>('/api/dashboard/pins', { method: 'POST', body: JSON.stringify(body) }),
  unpin: (id: string) => apiJson<{ status: string }>(`/api/dashboard/pins/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  export: (format: 'xlsx' | 'pdf', filters: DashboardFilters | null, sections?: string[]) =>
    download('/api/dashboard/export', {
      format, sections, from: filters?.from || null, to: filters?.to || null, store_id: filters?.store ? Number(filters.store) : null,
    }),
  history: (filters: { search: string; status: string; page: number; page_size: number }) =>
    apiJson<Paged<HistoryEntry>>(`/api/queries${query(filters)}`),
}
