import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useGetCurrenciesQuery, useGetTimeseriesQuery } from '../app/api'
import { useAppSelector } from '../app/hooks'
import RateChart from '../features/chart/RateChart'
import EmptyState from '../components/EmptyState'
import { SkeletonBlock } from '../components/Skeleton'
import Stat from '../components/Stat'
import { selectBase, selectRange } from '../features/filters/filtersSlice'
import { endDateFor, startDateFor } from '../lib/dateRange'
import { formatDate, formatPercent, formatRate, trendClass } from '../lib/format'
import { changeOver, indexedRows, stats, toPoints, valuesFor } from '../lib/series'

export default function CurrencyPage() {
  const { code = '' } = useParams()
  const currency = code.toUpperCase()
  const base = useAppSelector(selectBase)
  const range = useAppSelector(selectRange)

  const currenciesQuery = useGetCurrenciesQuery()
  const seriesQuery = useGetTimeseriesQuery({
    base,
    symbols: [currency],
    start: startDateFor(range),
    end: endDateFor(),
  })

  const points = useMemo(() => toPoints(seriesQuery.data), [seriesQuery.data])
  const values = useMemo(() => valuesFor(points, currency), [points, currency])
  const seriesStats = useMemo(() => stats(values), [values])
  const monthChange = useMemo(() => changeOver(points, currency, 21), [points, currency])
  const chartRows = useMemo(() => indexedRows(points, [currency]), [points, currency])

  const name = currenciesQuery.data?.[currency]

  if (currenciesQuery.isSuccess && !name) {
    return (
      <EmptyState title={`${currency} is not in the ECB reference set`}>
        <Link to="/">Back to the dashboard</Link>
      </EmptyState>
    )
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="notice" style={{ marginBottom: '0.3rem' }}>
            <Link to="/">Dashboard</Link> / {currency}
          </p>
          <h1>
            {currency} against {base}
          </h1>
          <p className="page-head__lede">{name ?? 'Loading currency…'}</p>
        </div>
        <span className="chip">{range} window</span>
      </div>

      <div className="grid grid--stats">
        <Stat
          label="Latest rate"
          value={values.length > 0 ? formatRate(values[values.length - 1]) : '—'}
          hint={seriesQuery.data ? formatDate(seriesQuery.data.end_date) : undefined}
        />
        <Stat
          label="1 month change"
          value={<span className={trendClass(monthChange)}>{formatPercent(monthChange)}</span>}
          hint="Against the base currency"
        />
        <Stat
          label="Range high / low"
          value={
            seriesStats ? `${formatRate(seriesStats.max)} / ${formatRate(seriesStats.min)}` : '—'
          }
          hint={`${values.length} observations`}
        />
        <Stat
          label="Mean / std dev"
          value={seriesStats ? `${formatRate(seriesStats.mean)} / ${formatRate(seriesStats.volatility)}` : '—'}
          hint="Standard deviation of daily rates"
        />
      </div>

      <div className="card">
        <div className="card__head">
          <h2 className="card__title">{currency} indexed to 100 at range start</h2>
        </div>
        {seriesQuery.isLoading ? (
          <SkeletonBlock height={320} />
        ) : seriesQuery.isError ? (
          <div className="alert" role="alert">
            <span>Could not load the series for {currency}.</span>
            <button type="button" className="btn btn--sm" onClick={() => void seriesQuery.refetch()}>
              Retry
            </button>
          </div>
        ) : chartRows.length === 0 ? (
          <EmptyState title="No observations in this window">
            Try a longer range from the dashboard.
          </EmptyState>
        ) : (
          <RateChart rows={chartRows} codes={[currency]} mode="indexed" base={base} />
        )}
      </div>
    </div>
  )
}
