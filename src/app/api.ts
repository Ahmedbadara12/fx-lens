import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import type { CurrenciesResponse, LatestResponse, TimeseriesResponse } from '../lib/types'

/**
 * One RTK Query slice for every read. Caching, de-duplication and re-fetch
 * behaviour come from the library instead of hand-written useEffect + fetch.
 */
export const fxApi = createApi({
  reducerPath: 'fxApi',
  baseQuery: fetchBaseQuery({ baseUrl: 'https://api.frankfurter.dev/v1' }),
  tagTypes: ['Currencies'],
  keepUnusedDataFor: 600,
  endpoints: (builder) => ({
    getCurrencies: builder.query<CurrenciesResponse, void>({
      query: () => '/currencies',
      providesTags: ['Currencies'],
    }),
    getLatest: builder.query<LatestResponse, { base: string; symbols: string[] }>({
      query: ({ base, symbols }) => ({
        url: '/latest',
        params: { base, symbols: symbols.join(',') },
      }),
    }),
    getTimeseries: builder.query<
      TimeseriesResponse,
      { base: string; symbols: string[]; start: string; end: string }
    >({
      query: ({ base, symbols, start, end }) => ({
        url: `/${start}..${end}`,
        params: { base, symbols: symbols.join(',') },
      }),
    }),
  }),
})

export const { useGetCurrenciesQuery, useGetLatestQuery, useGetTimeseriesQuery } = fxApi
