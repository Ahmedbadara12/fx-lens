import type { TimeseriesResponse } from './types'

export interface Point {
  date: string
  rates: Record<string, number>
}

/** Flatten the API's date -> {code: rate} map into an ordered, chart-friendly list. */
export function toPoints(response: TimeseriesResponse | undefined): Point[] {
  if (!response) return []
  return Object.entries(response.rates)
    .map(([date, rates]) => ({ date, rates }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export type ChartRow = { date: string } & Record<string, number | string>

/** Rebase every currency to 100 at the first point so different magnitudes compare. */
export function indexedRows(points: Point[], codes: string[]): ChartRow[] {
  const first = points[0]
  if (!first) return []
  return points.map((point) => {
    const row: ChartRow = { date: point.date }
    for (const code of codes) {
      const value = point.rates[code]
      const base = first.rates[code]
      row[code] = value !== undefined && base ? (value / base) * 100 : Number.NaN
    }
    return row
  })
}

/** Percent change from the first point, so series of any size share one axis. */
export function percentRows(points: Point[], codes: string[]): ChartRow[] {
  const first = points[0]
  if (!first) return []
  return points.map((point) => {
    const row: ChartRow = { date: point.date }
    for (const code of codes) {
      const value = point.rates[code]
      const base = first.rates[code]
      row[code] = value !== undefined && base ? ((value - base) / base) * 100 : Number.NaN
    }
    return row
  })
}

export function rawRows(points: Point[], codes: string[]): ChartRow[] {
  return points.map((point) => {
    const row: ChartRow = { date: point.date }
    for (const code of codes) {
      const value = point.rates[code]
      row[code] = value === undefined ? Number.NaN : value
    }
    return row
  })
}

export function valuesFor(points: Point[], code: string): number[] {
  return points.map((point) => point.rates[code]).filter((value): value is number => Number.isFinite(value))
}

/**
 * Percent change from the value `lookback` trading days ago to the latest value.
 * Returns null when there is not enough history, which the table renders as "—"
 * instead of a misleading 0%.
 */
export function changeOver(points: Point[], code: string, lookback: number): number | null {
  const values = valuesFor(points, code)
  if (values.length < 2) return null
  const index = Math.max(0, values.length - 1 - lookback)
  const from = values[index]
  const to = values[values.length - 1]
  if (!from) return null
  return ((to - from) / from) * 100
}

export interface SeriesStats {
  min: number
  max: number
  mean: number
  volatility: number
}

export function stats(values: number[]): SeriesStats | null {
  if (values.length === 0) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length
  return { min, max, mean, volatility: Math.sqrt(variance) }
}

/** Small SVG path for the table's sparkline column (no chart library needed). */
export function sparklinePath(values: number[], width = 84, height = 24): string {
  if (values.length < 2) return ''
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width
      const y = height - ((value - min) / span) * height
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')
}
