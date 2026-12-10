import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

export type Role = 'owner' | 'member'

export interface SessionUser {
  id: string
  email: string
  displayName: string
}

export interface Workspace {
  id: string
  name: string
  role: Role
  memberCount: number
}

export interface MeResponse {
  user: SessionUser
  workspaces: Workspace[]
}

export interface Member {
  userId: string
  email: string
  displayName: string
  role: Role
  joinedAt: string
}

export interface Watchlist {
  id: string
  name: string
  baseCurrency: string
  symbols: string[]
  range: string
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface SavedConversion {
  id: string
  fromCurrency: string
  toCurrency: string
  amount: number
  note: string | null
  createdBy: string
  createdAt: string
}

export interface AlertRule {
  id: string
  baseCurrency: string
  quoteCurrency: string
  direction: 'above' | 'below'
  threshold: number
  active: boolean
  lastCheckedAt: string | null
  createdAt: string
  triggerCount: number
}

export interface JobRun {
  id: string
  kind: string
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'dead'
  attempts: number
  maxAttempts: number
  lastError: string | null
  scheduledFor: string
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
}

interface ApiErrorShape {
  error?: { code?: string; message?: string }
}

/**
 * The app's own API, same origin, cookie session. Separate from fxApi, which
 * talks to the public Frankfurter rates API and stays unauthenticated.
 */
export const accountApi = createApi({
  reducerPath: 'accountApi',
  baseQuery: fetchBaseQuery({ baseUrl: '/api', credentials: 'include' }),
  tagTypes: ['Me', 'Members', 'Watchlists', 'Conversions', 'Alerts', 'Jobs'],
  endpoints: (build) => ({
    getMe: build.query<MeResponse, void>({
      query: () => '/me',
      providesTags: ['Me'],
    }),
    login: build.mutation<{ user: SessionUser }, { email: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
      invalidatesTags: ['Me', 'Watchlists', 'Alerts', 'Jobs'],
    }),
    register: build.mutation<{ user: SessionUser }, { email: string; password: string; displayName: string }>({
      query: (body) => ({ url: '/auth/register', method: 'POST', body }),
      invalidatesTags: ['Me'],
    }),
    logout: build.mutation<{ ok: boolean }, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
      invalidatesTags: ['Me'],
    }),
    getMembers: build.query<{ members: Member[] }, string>({
      query: (workspaceId) => `/workspaces/${workspaceId}/members`,
      providesTags: ['Members'],
    }),
    addMember: build.mutation<{ member: Member }, { workspaceId: string; email: string; role: Role }>({
      query: ({ workspaceId, ...body }) => ({ url: `/workspaces/${workspaceId}/members`, method: 'POST', body }),
      invalidatesTags: ['Members', 'Me'],
    }),
    getWatchlists: build.query<{ watchlists: Watchlist[] }, string>({
      query: (workspaceId) => `/workspaces/${workspaceId}/watchlists`,
      providesTags: ['Watchlists'],
    }),
    createWatchlist: build.mutation<
      { watchlist: Watchlist },
      { workspaceId: string; name: string; baseCurrency: string; symbols: string[]; range: string }
    >({
      query: ({ workspaceId, ...body }) => ({ url: `/workspaces/${workspaceId}/watchlists`, method: 'POST', body }),
      invalidatesTags: ['Watchlists'],
    }),
    deleteWatchlist: build.mutation<{ ok: boolean }, { workspaceId: string; watchlistId: string }>({
      query: ({ workspaceId, watchlistId }) => ({
        url: `/workspaces/${workspaceId}/watchlists/${watchlistId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Watchlists'],
    }),
    getConversions: build.query<{ conversions: SavedConversion[] }, string>({
      query: (workspaceId) => `/workspaces/${workspaceId}/conversions`,
      providesTags: ['Conversions'],
    }),
    createConversion: build.mutation<
      { conversion: SavedConversion },
      { workspaceId: string; fromCurrency: string; toCurrency: string; amount: number; note?: string }
    >({
      query: ({ workspaceId, ...body }) => ({ url: `/workspaces/${workspaceId}/conversions`, method: 'POST', body }),
      invalidatesTags: ['Conversions'],
    }),
    getAlerts: build.query<{ alerts: AlertRule[] }, string>({
      query: (workspaceId) => `/workspaces/${workspaceId}/alerts`,
      providesTags: ['Alerts'],
    }),
    createAlert: build.mutation<
      { alert: AlertRule },
      { workspaceId: string; baseCurrency: string; quoteCurrency: string; direction: 'above' | 'below'; threshold: number }
    >({
      query: ({ workspaceId, ...body }) => ({ url: `/workspaces/${workspaceId}/alerts`, method: 'POST', body }),
      invalidatesTags: ['Alerts'],
    }),
    deleteAlert: build.mutation<{ ok: boolean }, { workspaceId: string; alertId: string }>({
      query: ({ workspaceId, alertId }) => ({ url: `/workspaces/${workspaceId}/alerts/${alertId}`, method: 'DELETE' }),
      invalidatesTags: ['Alerts'],
    }),
    getJobs: build.query<{ jobs: JobRun[] }, string>({
      query: (workspaceId) => `/workspaces/${workspaceId}/jobs`,
      providesTags: ['Jobs'],
    }),
    retryJob: build.mutation<{ ok: boolean }, { workspaceId: string; jobId: string }>({
      query: ({ workspaceId, jobId }) => ({
        url: `/workspaces/${workspaceId}/jobs/${jobId}/retry`,
        method: 'POST',
      }),
      invalidatesTags: ['Jobs'],
    }),
  }),
})

export const {
  useGetMeQuery,
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useGetMembersQuery,
  useAddMemberMutation,
  useGetWatchlistsQuery,
  useCreateWatchlistMutation,
  useDeleteWatchlistMutation,
  useGetConversionsQuery,
  useCreateConversionMutation,
  useGetAlertsQuery,
  useCreateAlertMutation,
  useDeleteAlertMutation,
  useGetJobsQuery,
  useRetryJobMutation,
} = accountApi

export function apiErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'data' in error) {
    const data = (error as { data?: ApiErrorShape }).data
    if (data?.error?.message) return data.error.message
  }
  return 'Something went wrong. Try again.'
}
