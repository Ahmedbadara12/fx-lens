import { describe, expect, it } from 'vitest'
import reducer, {
  initialState,
  resetFilters,
  setBase,
  setChartMode,
  setRange,
  setSearch,
  setSymbols,
  toggleSymbol,
} from './filtersSlice'

describe('filtersSlice', () => {
  it('returns the initial state', () => {
    expect(reducer(undefined, { type: 'unknown' })).toEqual(initialState)
  })

  it('keeps the base currency out of the compared list', () => {
    const state = reducer(initialState, setBase('USD'))
    expect(state.base).toBe('USD')
    expect(state.symbols).not.toContain('USD')
  })

  it('toggles a currency on and off', () => {
    const added = reducer(initialState, toggleSymbol('CAD'))
    expect(added.symbols).toContain('CAD')
    const removed = reducer(added, toggleSymbol('CAD'))
    expect(removed.symbols).not.toContain('CAD')
  })

  it('never drops below one compared currency', () => {
    const single = reducer(initialState, setSymbols(['USD']))
    const state = reducer(single, toggleSymbol('USD'))
    expect(state.symbols).toEqual(['USD'])
  })

  it('caps the compared list at six', () => {
    let state = reducer(initialState, setSymbols(['USD', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD']))
    state = reducer(state, toggleSymbol('SEK'))
    expect(state.symbols).toHaveLength(6)
    expect(state.symbols).not.toContain('SEK')
  })

  it('stores range, chart mode and search', () => {
    let state = reducer(initialState, setRange('1Y'))
    state = reducer(state, setChartMode('percent'))
    state = reducer(state, setSearch('pound'))
    expect(state).toMatchObject({ range: '1Y', chartMode: 'percent', search: 'pound' })
  })

  it('resets to defaults', () => {
    const dirty = reducer(initialState, setRange('3Y'))
    expect(reducer(dirty, resetFilters())).toEqual(initialState)
  })
})
