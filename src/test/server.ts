import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { currenciesFixture, latestFixture, makeTimeseries } from './fixtures'

const API = 'https://api.frankfurter.dev/v1'

export const handlers = [
  http.get(`${API}/currencies`, () => HttpResponse.json(currenciesFixture)),

  http.get(`${API}/latest`, ({ request }) => {
    const url = new URL(request.url)
    const base = url.searchParams.get('base') ?? 'EUR'
    const symbols = (url.searchParams.get('symbols') ?? 'USD').split(',')
    const rates = Object.fromEntries(
      symbols.map((code) => [code, latestFixture.rates[code] ?? 1]),
    )
    return HttpResponse.json({ ...latestFixture, base, rates })
  }),

  http.get(`${API}/:range`, ({ request }) => {
    const url = new URL(request.url)
    const base = url.searchParams.get('base') ?? 'EUR'
    const symbols = (url.searchParams.get('symbols') ?? 'USD,GBP').split(',')
    return HttpResponse.json(makeTimeseries(base, symbols))
  }),
]

export const server = setupServer(...handlers)
