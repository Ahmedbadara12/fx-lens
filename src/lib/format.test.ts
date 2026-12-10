import { describe, expect, it } from 'vitest'
import { formatDate, formatPercent, formatRate, trendClass } from './format'

describe('formatRate', () => {
  it('formats with at least two decimals', () => {
    expect(formatRate(1.088)).toBe('1.088')
    expect(formatRate(175.38)).toBe('175.38')
  })

  it('handles missing values without printing NaN', () => {
    expect(formatRate(null)).toBe('—')
    expect(formatRate(undefined)).toBe('—')
    expect(formatRate(Number.NaN)).toBe('—')
  })
})

describe('formatPercent', () => {
  it('adds a sign for positive and negative moves', () => {
    expect(formatPercent(1.2345)).toBe('+1.23%')
    expect(formatPercent(-0.5)).toBe('-0.50%')
    expect(formatPercent(0)).toBe('0.00%')
  })
})

describe('formatDate', () => {
  it('renders an ISO date without shifting the day', () => {
    expect(formatDate('2026-12-09')).toBe('9 Dec 2026')
    expect(formatDate('2026-01-01')).toBe('1 Jan 2026')
  })
})

describe('trendClass', () => {
  it('maps direction to a css class', () => {
    expect(trendClass(2)).toBe('up')
    expect(trendClass(-2)).toBe('down')
    expect(trendClass(0)).toBe('')
    expect(trendClass(null)).toBe('')
  })
})
