import { DEFAULT_BASE, DEFAULT_COMPARE, MAX_COMPARE_CURRENCIES } from '../../lib/constants'
import type { ChartMode, RangeKey } from '../../lib/types'
import type { FiltersState } from './filtersSlice'

const RANGES: RangeKey[] = ['1M', '3M', '6M', '1Y', '3Y']
const MODES: ChartMode[] = ['indexed', 'percent']
const CODE = /^[A-Z]{3}$/

/**
 * The URL is a shareable snapshot of the dashboard. It is read once on mount to
 * hydrate Redux, then written back on every change (replace, not push, so the
 * back button still leaves the page instead of walking through filter states).
 */
export function readFilters(params: URLSearchParams): Partial<FiltersState> {
  const result: Partial<FiltersState> = {}

  const base = params.get('base')?.toUpperCase()
  if (base && CODE.test(base)) result.base = base

  const range = params.get('range') as RangeKey | null
  if (range && RANGES.includes(range)) result.range = range

  const mode = params.get('mode') as ChartMode | null
  if (mode && MODES.includes(mode)) result.chartMode = mode

  const symbols = params
    .get('symbols')
    ?.split(',')
    .map((code) => code.trim().toUpperCase())
    .filter((code) => CODE.test(code))
  if (symbols && symbols.length > 0) {
    const resolvedBase = result.base ?? DEFAULT_BASE
    const unique = [...new Set(symbols)].filter((code) => code !== resolvedBase)
    if (unique.length > 0) result.symbols = unique.slice(0, MAX_COMPARE_CURRENCIES)
  }

  const search = params.get('q')
  if (search) result.search = search

  return result
}

export function writeFilters(state: FiltersState): URLSearchParams {
  const params = new URLSearchParams()
  params.set('base', state.base)
  if (state.symbols.length > 0) params.set('symbols', state.symbols.join(','))
  params.set('range', state.range)
  if (state.chartMode !== 'indexed') params.set('mode', state.chartMode)
  if (state.search) params.set('q', state.search)
  return params
}

export function filtersEqual(a: FiltersState, b: FiltersState): boolean {
  return (
    a.base === b.base &&
    a.range === b.range &&
    a.chartMode === b.chartMode &&
    a.search === b.search &&
    a.symbols.join(',') === b.symbols.join(',')
  )
}

export const defaultFilterQuery = (): string =>
  writeFilters({
    base: DEFAULT_BASE,
    symbols: DEFAULT_COMPARE,
    range: '3M',
    chartMode: 'indexed',
    search: '',
  }).toString()
