import { describe, expect, it } from 'vitest'
import { daysBetween, endDateFor, startDateFor } from './dateRange'

const now = new Date('2026-12-10T09:00:00Z')

describe('startDateFor', () => {
  it('subtracts the range length in days', () => {
    expect(startDateFor('1M', now)).toBe('2026-11-05')
    expect(daysBetween(startDateFor('1M', now), endDateFor(now))).toBeGreaterThanOrEqual(31)
  })

  it('always fetches at least 35 days so change columns have history', () => {
    expect(daysBetween(startDateFor('1M', now), endDateFor(now))).toBeGreaterThanOrEqual(35)
  })
})

describe('daysBetween', () => {
  it('ignores invalid input instead of returning NaN', () => {
    expect(daysBetween('nonsense', '2026-12-10')).toBe(0)
  })
})
