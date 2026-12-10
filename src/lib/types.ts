/** Shapes returned by the Frankfurter API (https://frankfurter.dev). */

export type CurrenciesResponse = Record<string, string>

export interface LatestResponse {
  amount: number
  base: string
  date: string
  rates: Record<string, number>
}

export interface TimeseriesResponse {
  amount: number
  base: string
  start_date: string
  end_date: string
  /** date -> { currencyCode: rate } */
  rates: Record<string, Record<string, number>>
}

export type RangeKey = '1M' | '3M' | '6M' | '1Y' | '3Y'

export type ChartMode = 'indexed' | 'percent'

export interface CurrencyMeta {
  code: string
  name: string
}
