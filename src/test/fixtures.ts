import type { CurrenciesResponse, LatestResponse, TimeseriesResponse } from '../lib/types'

export const currenciesFixture: CurrenciesResponse = {
  EUR: 'Euro',
  USD: 'US Dollar',
  GBP: 'British Pound',
  JPY: 'Japanese Yen',
  CHF: 'Swiss Franc',
  EGP: 'Egyptian Pound',
}

export const latestFixture: LatestResponse = {
  amount: 1,
  base: 'EUR',
  date: '2026-12-09',
  rates: { USD: 1.088, GBP: 0.8531, JPY: 175.38, CHF: 0.9412, EGP: 52.41 },
}

/** Deterministic 40-day series: USD drifts up, GBP drifts down, JPY flat-ish. */
export function makeTimeseries(base = 'EUR', codes = ['USD', 'GBP']): TimeseriesResponse {
  const rates: Record<string, Record<string, number>> = {}
  const start = Date.UTC(2026, 10, 1)
  for (let index = 0; index < 40; index += 1) {
    const day = new Date(start + index * 86_400_000).toISOString().slice(0, 10)
    const drift = index / 39
    rates[day] = {
      USD: 1.05 + drift * 0.04,
      GBP: 0.9 - drift * 0.05,
      JPY: 170 + drift * 5,
      CHF: 0.94 + drift * 0.002,
      EGP: 52 + drift,
    }
  }
  const days = Object.keys(rates)
  const filtered: Record<string, Record<string, number>> = {}
  for (const [day, values] of Object.entries(rates)) {
    filtered[day] = Object.fromEntries(codes.map((code) => [code, values[code]]))
  }
  return {
    amount: 1,
    base,
    start_date: days[0],
    end_date: days[days.length - 1],
    rates: filtered,
  }
}
