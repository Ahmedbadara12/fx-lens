import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { DEFAULT_BASE, DEFAULT_COMPARE, MAX_COMPARE_CURRENCIES } from '../../lib/constants'
import type { ChartMode, RangeKey } from '../../lib/types'
import type { RootState } from '../../app/store'

export interface FiltersState {
  base: string
  symbols: string[]
  range: RangeKey
  chartMode: ChartMode
  search: string
}

export const initialState: FiltersState = {
  base: DEFAULT_BASE,
  symbols: DEFAULT_COMPARE,
  range: '3M',
  chartMode: 'indexed',
  search: '',
}

const filtersSlice = createSlice({
  name: 'filters',
  initialState,
  reducers: {
    setBase(state, action: PayloadAction<string>) {
      const next = action.payload.toUpperCase()
      if (next === state.base) return
      state.base = next
      // The base currency cannot also be a compared currency.
      state.symbols = state.symbols.filter((code) => code !== next)
    },
    setRange(state, action: PayloadAction<RangeKey>) {
      state.range = action.payload
    },
    setChartMode(state, action: PayloadAction<ChartMode>) {
      state.chartMode = action.payload
    },
    setSearch(state, action: PayloadAction<string>) {
      state.search = action.payload
    },
    toggleSymbol(state, action: PayloadAction<string>) {
      const code = action.payload.toUpperCase()
      if (code === state.base) return
      const selected = state.symbols.includes(code)
      if (selected) {
        if (state.symbols.length === 1) return // always compare against something
        state.symbols = state.symbols.filter((item) => item !== code)
        return
      }
      if (state.symbols.length >= MAX_COMPARE_CURRENCIES) return
      state.symbols = [...state.symbols, code]
    },
    setSymbols(state, action: PayloadAction<string[]>) {
      const next = action.payload
        .map((code) => code.toUpperCase())
        .filter((code, index, all) => code !== state.base && all.indexOf(code) === index)
        .slice(0, MAX_COMPARE_CURRENCIES)
      state.symbols = next.length > 0 ? next : [DEFAULT_COMPARE[0]]
    },
    resetFilters() {
      return initialState
    },
  },
})

export const { setBase, setRange, setChartMode, setSearch, toggleSymbol, setSymbols, resetFilters } =
  filtersSlice.actions

export const selectFilters = (state: RootState) => state.filters
export const selectBase = (state: RootState) => state.filters.base
export const selectSymbols = (state: RootState) => state.filters.symbols
export const selectRange = (state: RootState) => state.filters.range
export const selectChartMode = (state: RootState) => state.filters.chartMode
export const selectSearch = (state: RootState) => state.filters.search

export default filtersSlice.reducer
