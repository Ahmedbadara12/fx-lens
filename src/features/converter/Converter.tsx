import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useGetLatestQuery } from '../../app/api'
import { useAppSelector } from '../../app/hooks'
import { formatDate, formatRate } from '../../lib/format'
import { selectBase, selectSymbols } from '../filters/filtersSlice'
import { converterSchema, parseAmount, type ConverterValues } from './schema'

interface Props {
  currencies: Record<string, string>
}

interface Result {
  from: string
  to: string
  amount: number
  converted: number
  rate: number
  date: string
}

export default function Converter({ currencies }: Props) {
  const base = useAppSelector(selectBase)
  const symbols = useAppSelector(selectSymbols)
  const [result, setResult] = useState<Result | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ConverterValues>({
    resolver: zodResolver(converterSchema),
    defaultValues: { amount: '1000', from: base, to: symbols[0] ?? 'USD' },
    mode: 'onSubmit',
  })

  const from = watch('from')
  const to = watch('to')

  const { data: latest, isFetching, isError, refetch } = useGetLatestQuery(
    { base: from, symbols: [to] },
    { skip: !from || !to || from === to },
  )

  const options = Object.entries(currencies).sort(([a], [b]) => a.localeCompare(b))

  function onSubmit(values: ConverterValues) {
    const rate = latest?.rates[values.to]
    if (!rate) return
    const amount = parseAmount(values.amount)
    setResult({
      from: values.from,
      to: values.to,
      amount,
      converted: amount * rate,
      rate,
      date: latest.date,
    })
  }

  return (
    <div className="grid grid--split">
      <div className="card">
        <h2 className="card__title" style={{ marginBottom: '0.9rem' }}>
          Convert an amount
        </h2>
        <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="field">
            <label className="field__label" htmlFor="amount">
              Amount
            </label>
            <input
              id="amount"
              className="input"
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={errors.amount ? 'true' : 'false'}
              aria-describedby={errors.amount ? 'amount-error' : undefined}
              {...register('amount')}
            />
            {errors.amount ? (
              <p className="field__error" id="amount-error" role="alert">
                {errors.amount.message}
              </p>
            ) : null}
          </div>

          <div className="row" style={{ alignItems: 'flex-end' }}>
            <div className="field" style={{ flex: '1 1 160px' }}>
              <label className="field__label" htmlFor="from">
                From
              </label>
              <select id="from" className="select" {...register('from')}>
                {options.map(([code, name]) => (
                  <option key={code} value={code}>
                    {code} — {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ flex: '1 1 160px' }}>
              <label className="field__label" htmlFor="to">
                To
              </label>
              <select
                id="to"
                className="select"
                aria-invalid={errors.to ? 'true' : 'false'}
                aria-describedby={errors.to ? 'to-error' : undefined}
                {...register('to')}
              >
                {options.map(([code, name]) => (
                  <option key={code} value={code}>
                    {code} — {name}
                  </option>
                ))}
              </select>
              {errors.to ? (
                <p className="field__error" id="to-error" role="alert">
                  {errors.to.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="row">
            <button type="submit" className="btn btn--primary" disabled={isSubmitting || isFetching}>
              {isFetching ? 'Fetching rate…' : 'Convert'}
            </button>
            <span className="chip">
              {isError ? 'Rate unavailable' : latest ? `Rate as of ${formatDate(latest.date)}` : 'Live ECB rate'}
            </span>
          </div>
        </form>

        {isError ? (
          <div className="alert" role="alert" style={{ marginTop: '1rem' }}>
            <span>The rate service did not answer.</span>
            <button type="button" className="btn btn--sm" onClick={() => void refetch()}>
              Retry
            </button>
          </div>
        ) : null}
      </div>

      <div className="card" aria-live="polite">
        <h2 className="card__title">Result</h2>
        {result ? (
          <>
            <p className="stat__value" style={{ fontSize: '1.8rem', marginTop: '0.5rem' }}>
              {formatRate(result.converted)} {result.to}
            </p>
            <p className="stat__hint">
              {formatRate(result.amount)} {result.from} at 1 {result.from} = {formatRate(result.rate)}{' '}
              {result.to} ({formatDate(result.date)})
            </p>
            <p className="stat__hint">
              Reverse: 1 {result.to} = {formatRate(1 / result.rate)} {result.from}
            </p>
          </>
        ) : (
          <p className="page-head__lede" style={{ marginTop: '0.5rem' }}>
            Enter an amount and pick two currencies. Validation errors appear under the field that
            caused them.
          </p>
        )}
      </div>
    </div>
  )
}
