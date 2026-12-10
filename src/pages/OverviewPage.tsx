import { useMemo } from 'react'
import { useGetCurrenciesQuery, useGetTimeseriesQuery } from '../app/api'
import { useAppDispatch, useAppSelector } from '../app/hooks'
import RateChart from '../features/chart/RateChart'
import BaseCurrencySelect from '../features/currencies/BaseCurrencySelect'
import CurrencyChecklist from '../features/currencies/CurrencyChecklist'
import {
  selectBase,
  selectChartMode,
  selectRange,
  selectSearch,
  selectSymbols,
  setChartMode,
  setRange,
  setSearch,
} from '../features/filters/filtersSlice'
import RatesTable, { type RateRow } from '../features/rates/RatesTable'
import EmptyState from '../components/EmptyState'
import { SkeletonBlock, TableSkeleton } from '../components/Skeleton'
import Stat from '../components/Stat'
import { RANGE_LABELS } from '../lib/constants'
import { endDateFor, startDateFor } from '../lib/dateRange'
import { formatDate, formatPercent, trendClass } from '../lib/format'
import { changeOver, indexedRows, percentRows, toPoints, valuesFor } from '../lib/series'
import type { ChartMode, RangeKey } from '../lib/types'

const RANGE_OPTIONS: RangeKey[] = ['1M', '3M', '6M', '1Y', '3Y']
const MODE_OPTIONS: { value: ChartMode; label: string }[] = [
  { value: 'indexed', label: 'Indexed' },
  { value: 'percent', label: 'Change %' },
]

export default function OverviewPage() {
  const dispatch = useAppDispatch()
  const base = useAppSelector(selectBase)
  const symbols = useAppSelector(selectSymbols)
  const range = useAppSelector(selectRange)
  const mode = useAppSelector(selectChartMode)
  const search = useAppSelector(selectSearch)

  const currenciesQuery = useGetCurrenciesQuery()
  const start = startDateFor(range)
  const end = endDateFor()

  const seriesQuery = useGetTimeseriesQuery(
    { base, symbols, start, end },
    { skip: symbols.length === 0 },
  )

  const points = useMemo(() => toPoints(seriesQuery.data), [seriesQuery.data])
  const chartRows = useMemo(
    () => (mode === 'indexed' ? indexedRows(points, symbols) : percentRows(points, symbols)),
    [points, symbols, mode],
  )

  const rows = useMemo<RateRow[]>(() => {
    const names = currenciesQuery.data ?? {}
    return symbols.map((code) => ({
      code,
      name: names[code] ?? code,
      rate: valuesFor(points, code).at(-1) ?? null,
      day: changeOver(points, code, 1),
      week: changeOver(points, code, 5),
      month: changeOver(points, code, 21),
      spark: valuesFor(points, code).slice(-30),
    }))
  }, [symbols, points, currenciesQuery.data])

  const biggestMover = useMemo(() => {
    const ranked = rows
      .filter((row) => row.month !== null)
      .sort((a, b) => Math.abs(b.month ?? 0) - Math.abs(a.month ?? 0))
    return ranked[0] ?? null
  }, [rows])

  const isLoading = seriesQuery.isLoading || currenciesQuery.isLoading
  const hasError = seriesQuery.isError || currenciesQuery.isError

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Currency dashboard</h1>
          <p className="page-head__lede">
            Live European Central Bank reference rates. Pick a base currency, compare up to six
            others, and read the trend over {RANGE_LABELS[range].toLowerCase()}.
          </p>
        </div>
        <span className="chip">{currenciesQuery.data ? `${Object.keys(currenciesQuery.data).length} currencies tracked` : 'Loading currencies'}</span>
      </div>

      <div className="grid grid--stats">
        <Stat
          label="Base currency"
          value={base}
          hint={currenciesQuery.data?.[base] ?? '—'}
        />
        <Stat
          label="Latest reference date"
          value={seriesQuery.data ? formatDate(seriesQuery.data.end_date) : '—'}
          hint="ECB publishes on working days"
        />
        <Stat
          label="Compared"
          value={`${symbols.length} of 6`}
          hint={symbols.join(' · ')}
        />
        <Stat
          label={`Biggest 1 month move vs ${base}`}
          value={
            biggestMover ? (
              <span className={trendClass(biggestMover.month)}>
                {biggestMover.code} {formatPercent(biggestMover.month)}
              </span>
            ) : (
              '—'
            )
          }
          hint={biggestMover?.name ?? 'Not enough history'}
        />
      </div>

      <div className="card">
        <div className="card__head">
          <h2 className="card__title">Performance vs {base}</h2>
          <div className="row">
            <div className="segmented" role="group" aria-label="Chart mode">
              {MODE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={mode === option.value}
                  onClick={() => dispatch(setChartMode(option.value))}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="segmented" role="group" aria-label="Date range">
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={range === option}
                  onClick={() => dispatch(setRange(option))}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isLoading ? (
          <SkeletonBlock height={340} />
        ) : hasError ? (
          <div className="alert" role="alert">
            <span>Could not load rates from the ECB feed.</span>
            <button type="button" className="btn btn--sm" onClick={() => void seriesQuery.refetch()}>
              Retry
            </button>
          </div>
        ) : chartRows.length === 0 ? (
          <EmptyState title="No data for this range">
            Try a longer range, or a different base currency.
          </EmptyState>
        ) : (
          <RateChart rows={chartRows} codes={symbols} mode={mode} base={base} />
        )}
      </div>

      <div className="grid grid--split">
        <RatesTable
          rows={rows}
          base={base}
          search={search}
          onSearchChange={(value) => dispatch(setSearch(value))}
        />

        <div className="card stack" style={{ gap: '0.9rem', alignSelf: 'start' }}>
          <BaseCurrencySelect currencies={currenciesQuery.data ?? { [base]: base }} />
          <CurrencyChecklist currencies={currenciesQuery.data ?? { [base]: base }} />
          {seriesQuery.isFetching && !isLoading ? (
            <p className="notice" role="status">
              Refreshing rates…
            </p>
          ) : null}
          <p className="notice">
            Every filter lives in the URL, so the address bar is a shareable snapshot of this view.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="card">
          <TableSkeleton rows={3} />
        </div>
      ) : null}
    </div>
  )
}
