const rateFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
})

const compactFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 2,
})

export function formatRate(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return rateFormatter.format(value)
}

export function formatAmount(value: number | null | undefined, code: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${formatRate(value)} ${code}`
}

export function formatPercent(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(digits)}%`
}

export function formatCompact(value: number): string {
  return compactFormatter.format(value)
}

/** 2026-12-09 -> "9 Dec 2026" without depending on the runtime locale. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

/** 2026-12-09 -> "9 Dec" for axis ticks. */
export function formatDateShort(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date)
}

export function trendClass(value: number | null | undefined): 'up' | 'down' | '' {
  if (value === null || value === undefined || value === 0 || Number.isNaN(value)) return ''
  return value > 0 ? 'up' : 'down'
}
