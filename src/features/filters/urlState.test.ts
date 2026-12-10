import { describe, expect, it } from 'vitest'
import { readFilters, writeFilters } from './urlState'
import { initialState } from './filtersSlice'

describe('readFilters', () => {
  it('reads a full query string', () => {
    const params = new URLSearchParams('base=usd&symbols=gbp,JPY&range=1Y&mode=percent&q=yen')
    expect(readFilters(params)).toEqual({
      base: 'USD',
      symbols: ['GBP', 'JPY'],
      range: '1Y',
      chartMode: 'percent',
      search: 'yen',
    })
  })

  it('ignores junk values instead of breaking the dashboard', () => {
    const params = new URLSearchParams('base=US&symbols=,,&range=5Y&mode=nope')
    expect(readFilters(params)).toEqual({})
  })

  it('drops the base currency from the compared list', () => {
    const params = new URLSearchParams('base=EUR&symbols=EUR,USD')
    expect(readFilters(params).symbols).toEqual(['USD'])
  })
})

describe('writeFilters', () => {
  it('round-trips through readFilters', () => {
    const params = writeFilters({ ...initialState, range: '6M', search: 'franc' })
    expect(readFilters(params)).toEqual({
      base: initialState.base,
      symbols: initialState.symbols,
      range: '6M',
      search: 'franc',
    })
  })

  it('omits defaults that add noise', () => {
    const params = writeFilters(initialState)
    expect(params.get('mode')).toBeNull()
    expect(params.get('q')).toBeNull()
  })
})
