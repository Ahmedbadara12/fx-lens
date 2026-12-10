import type { RangeKey } from './types'

export const RANGE_LABELS: Record<RangeKey, string> = {
  '1M': '1 month',
  '3M': '3 months',
  '6M': '6 months',
  '1Y': '1 year',
  '3Y': '3 years',
}

/** Calendar days fetched for each range preset. */
export const RANGE_DAYS: Record<RangeKey, number> = {
  '1M': 31,
  '3M': 92,
  '6M': 183,
  '1Y': 366,
  '3Y': 1096,
}

/** Table change columns always need at least this much history. */
export const MIN_LOOKBACK_DAYS = 35

export const MAX_COMPARE_CURRENCIES = 6

export const CHART_COLORS = ['#3ddc97', '#7c9cff', '#ffc46b', '#ff6f7d', '#59d0e8', '#c58cff']

const SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CNY: '¥',
  INR: '₹',
  EGP: 'E£',
  SAR: '﷼',
  AED: 'د.إ',
  CHF: 'Fr',
  CAD: 'C$',
  AUD: 'A$',
  NZD: 'NZ$',
  SEK: 'kr',
  NOK: 'kr',
  DKK: 'kr',
  PLN: 'zł',
  CZK: 'Kč',
  HUF: 'Ft',
  TRY: '₺',
  BRL: 'R$',
  MXN: 'MX$',
  ZAR: 'R',
  KRW: '₩',
  SGD: 'S$',
  HKD: 'HK$',
  ILS: '₪',
  THB: '฿',
  MYR: 'RM',
  PHP: '₱',
  IDR: 'Rp',
  RON: 'lei',
  BGN: 'лв',
  ISK: 'kr',
}

export function currencySymbol(code: string): string {
  return SYMBOLS[code] ?? code
}

/** Currencies shown when nothing is stored in the URL. */
export const DEFAULT_COMPARE = ['USD', 'GBP', 'JPY', 'CHF']
export const DEFAULT_BASE = 'EUR'
