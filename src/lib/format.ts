export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
  return null
}

const MONEY = /revenue|profit|price|cost|amount|doanh_thu/i
const RATIO = /percent|pct|share|margin|rate|ratio/i
const IDENTIFIER = /(^|_)(id|year|month|quarter|day|week)$/i

export const compact = (value: number) =>
  Math.abs(value) < 10_000 ? value.toLocaleString('en-US') : value.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 })

/** A cell as text; the column name decides the unit. */
export function formatValue(value: unknown, column = ''): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  const text = String(value)
  if (/^\d{4}-\d{2}-\d{2}[T ]00:00/.test(text)) return text.slice(0, 10)
  const number = toNumber(value)
  if (number === null || IDENTIFIER.test(column)) return text
  if (MONEY.test(column) && !RATIO.test(column)) return `$${number.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return number.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

export const formatDateTime = (value: string) => new Date(value).toLocaleString()

/** "category_name" -> "Category name" */
export const columnTitle = (column: string) => {
  const text = column.replace(/_/g, ' ').trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}
