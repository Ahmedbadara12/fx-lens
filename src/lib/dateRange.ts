import { MIN_LOOKBACK_DAYS, RANGE_DAYS } from './constants'
import type { RangeKey } from './types'

const DAY_MS = 86_400_000

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/**
 * Start date for a range preset, in UTC. The end date is always today: the ECB
 * publishes reference rates for working days only, so the API returns the most
 * recent available day and the app never needs to guess a holiday.
 */
export function startDateFor(range: RangeKey, now: Date = new Date()): string {
  const days = Math.max(RANGE_DAYS[range], MIN_LOOKBACK_DAYS)
  return toIso(new Date(now.getTime() - days * DAY_MS))
}

export function endDateFor(now: Date = new Date()): string {
  return toIso(now)
}

export function daysBetween(startIso: string, endIso: string): number {
  const start = Date.parse(`${startIso}T00:00:00Z`)
  const end = Date.parse(`${endIso}T00:00:00Z`)
  if (Number.isNaN(start) || Number.isNaN(end)) return 0
  return Math.round((end - start) / DAY_MS)
}
