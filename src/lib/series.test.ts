import { describe, expect, it } from 'vitest'
import { changeOver, indexedRows, percentRows, sparklinePath, stats, toPoints, valuesFor } from './series'
import { makeTimeseries } from '../test/fixtures'

const response = makeTimeseries('EUR', ['USD', 'GBP'])
const points = toPoints(response)

describe('toPoints', () => {
  it('sorts dates ascending', () => {
    const dates = points.map((point) => point.date)
    expect(dates).toEqual([...dates].sort())
    expect(points).toHaveLength(40)
  })

  it('returns an empty list for a missing response', () => {
    expect(toPoints(undefined)).toEqual([])
  })
})

describe('indexedRows', () => {
  it('rebases every series to 100 at the first point', () => {
    const rows = indexedRows(points, ['USD', 'GBP'])
    expect(rows[0].USD).toBeCloseTo(100)
    expect(rows[0].GBP).toBeCloseTo(100)
    expect(Number(rows[rows.length - 1].USD)).toBeGreaterThan(100)
    expect(Number(rows[rows.length - 1].GBP)).toBeLessThan(100)
  })
})

describe('percentRows', () => {
  it('starts every series at zero and reports the change since then', () => {
    const rows = percentRows(points, ['USD', 'GBP'])
    expect(rows[0].USD).toBeCloseTo(0)
    const last = Number(rows[rows.length - 1].USD)
    const expected = ((valuesFor(points, 'USD').at(-1)! - points[0].rates.USD) / points[0].rates.USD) * 100
    expect(last).toBeCloseTo(expected)
    expect(Number(rows[rows.length - 1].GBP)).toBeLessThan(0)
  })
})

describe('changeOver', () => {
  it('computes percent change across a lookback', () => {
    const values = valuesFor(points, 'USD')
    const expected = ((values.at(-1)! - values.at(-2)!) / values.at(-2)!) * 100
    expect(changeOver(points, 'USD', 1)).toBeCloseTo(expected)
  })

  it('returns null when there is not enough history', () => {
    expect(changeOver(points.slice(0, 1), 'USD', 5)).toBeNull()
  })
})

describe('stats', () => {
  it('reports min, max, mean and volatility', () => {
    const result = stats([1, 2, 3, 4])
    expect(result).not.toBeNull()
    expect(result!.min).toBe(1)
    expect(result!.max).toBe(4)
    expect(result!.mean).toBe(2.5)
    expect(result!.volatility).toBeCloseTo(Math.sqrt(1.25))
  })

  it('returns null for an empty series', () => {
    expect(stats([])).toBeNull()
  })
})

describe('sparklinePath', () => {
  it('starts with a move command and needs two points', () => {
    expect(sparklinePath([1])).toBe('')
    expect(sparklinePath([1, 2, 3]).startsWith('M')).toBe(true)
  })
})
