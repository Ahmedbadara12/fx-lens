import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPercent, formatRate, trendClass } from '../../lib/format'
import Sparkline from './Sparkline'

export interface RateRow {
  code: string
  name: string
  rate: number | null
  day: number | null
  week: number | null
  month: number | null
  spark: number[]
}

type SortKey = 'code' | 'rate' | 'day' | 'week' | 'month'
type Direction = 'asc' | 'desc'

interface Props {
  rows: RateRow[]
  base: string
  search: string
  onSearchChange: (value: string) => void
}

const COLUMNS: { key: SortKey; label: string; numeric: boolean }[] = [
  { key: 'code', label: 'Currency', numeric: false },
  { key: 'rate', label: 'Rate', numeric: true },
  { key: 'day', label: '1 day', numeric: true },
  { key: 'week', label: '1 week', numeric: true },
  { key: 'month', label: '1 month', numeric: true },
]

export default function RatesTable({ rows, base, search, onSearchChange }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; direction: Direction }>({
    key: 'code',
    direction: 'asc',
  })

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return rows
    return rows.filter(
      (row) => row.code.toLowerCase().includes(term) || row.name.toLowerCase().includes(term),
    )
  }, [rows, search])

  const sorted = useMemo(() => {
    const factor = sort.direction === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => {
      if (sort.key === 'code') return a.code.localeCompare(b.code) * factor
      const left = a[sort.key]
      const right = b[sort.key]
      if (left === null) return 1
      if (right === null) return -1
      return (left - right) * factor
    })
  }, [filtered, sort])

  function toggleSort(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: key === 'code' ? 'asc' : 'desc' },
    )
  }

  return (
    <div className="card card--flush">
      <div className="card__head" style={{ padding: '1rem 1rem 0' }}>
        <h2 className="card__title">Rates against {base}</h2>
        <div className="field" style={{ minWidth: 220 }}>
          <label className="sr-only" htmlFor="rate-search">
            Filter currencies by code or name
          </label>
          <input
            id="rate-search"
            className="input"
            type="search"
            placeholder="Filter, e.g. GBP or Pound"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>
      </div>
      <div className="table-wrap">
        <table className="data">
          <caption>
            {sorted.length} {sorted.length === 1 ? 'currency' : 'currencies'} · 1 {base} buys the
            amount shown
          </caption>
          <thead>
            <tr>
              {COLUMNS.map((column) => {
                const active = sort.key === column.key
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button type="button" className="sort-btn" onClick={() => toggleSort(column.key)}>
                      {column.label}
                      <span aria-hidden="true">{active ? (sort.direction === 'asc' ? '▲' : '▼') : '↕'}</span>
                    </button>
                  </th>
                )
              })}
              <th scope="col">
                <span className="sr-only">30 day trend</span>
                <span aria-hidden="true">Trend</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr key={row.code}>
                <th scope="row" style={{ fontWeight: 500 }}>
                  <span className="currency-cell">
                    <span className="currency-flag" aria-hidden="true">
                      {row.code.slice(0, 2)}
                    </span>
                    <span>
                      <Link to={`/currency/${row.code}`}>{row.code}</Link>
                      <span className="stat__hint" style={{ display: 'block' }}>
                        {row.name}
                      </span>
                    </span>
                  </span>
                </th>
                <td className="num">{formatRate(row.rate)}</td>
                <td className={`num ${trendClass(row.day)}`}>{formatPercent(row.day)}</td>
                <td className={`num ${trendClass(row.week)}`}>{formatPercent(row.week)}</td>
                <td className={`num ${trendClass(row.month)}`}>{formatPercent(row.month)}</td>
                <td>
                  <Sparkline values={row.spark} trend={row.month} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length === 0 ? (
        <div className="empty">
          <p>No currency matches “{search}”.</p>
        </div>
      ) : null}
    </div>
  )
}
