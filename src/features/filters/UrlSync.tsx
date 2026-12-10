import { useEffect, useRef } from 'react'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { selectFilters, setBase, setChartMode, setRange, setSearch, setSymbols } from './filtersSlice'
import { readFilters, writeFilters } from './urlState'

/**
 * Two-way bridge between Redux filters and the query string.
 * - On mount: URL wins, so a shared link reproduces the sender's dashboard.
 * - Afterwards: Redux wins, and changes are mirrored into the URL with
 *   replaceState so the browser back button leaves the page rather than
 *   stepping through every filter change.
 */
export default function UrlSync() {
  const dispatch = useAppDispatch()
  const filters = useAppSelector(selectFilters)
  const hydrated = useRef(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = readFilters(params)
    if (fromUrl.base) dispatch(setBase(fromUrl.base))
    if (fromUrl.symbols) dispatch(setSymbols(fromUrl.symbols))
    if (fromUrl.range) dispatch(setRange(fromUrl.range))
    if (fromUrl.chartMode) dispatch(setChartMode(fromUrl.chartMode))
    if (fromUrl.search) dispatch(setSearch(fromUrl.search))
    hydrated.current = true
  }, [dispatch])

  useEffect(() => {
    if (!hydrated.current) return
    const params = writeFilters(filters).toString()
    const next = `${window.location.pathname}${params ? `?${params}` : ''}`
    if (`${window.location.pathname}${window.location.search}` !== next) {
      window.history.replaceState(null, '', next)
    }
  }, [filters])

  return null
}
