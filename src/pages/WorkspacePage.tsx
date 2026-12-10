import { useMemo, useState } from 'react'
import { useAppDispatch, useAppSelector } from '../app/hooks'
import {
  apiErrorMessage,
  useAddMemberMutation,
  useCreateAlertMutation,
  useCreateWatchlistMutation,
  useDeleteAlertMutation,
  useDeleteWatchlistMutation,
  useGetAlertsQuery,
  useGetJobsQuery,
  useGetMeQuery,
  useGetMembersQuery,
  useGetWatchlistsQuery,
  useRetryJobMutation,
} from '../app/accountApi'
import { setActiveWorkspace } from '../features/workspace/workspaceSlice'

export default function WorkspacePage() {
  const dispatch = useAppDispatch()
  const { data: me } = useGetMeQuery()
  const storedId = useAppSelector((state) => state.workspace.activeWorkspaceId)
  const workspace = useMemo(() => {
    if (!me) return null
    return me.workspaces.find((entry) => entry.id === storedId) ?? me.workspaces[0] ?? null
  }, [me, storedId])

  const workspaceId = workspace?.id ?? ''
  const isOwner = workspace?.role === 'owner'

  const { data: members } = useGetMembersQuery(workspaceId, { skip: !workspaceId })
  const { data: watchlists } = useGetWatchlistsQuery(workspaceId, { skip: !workspaceId })
  const { data: alerts } = useGetAlertsQuery(workspaceId, { skip: !workspaceId })
  const { data: jobs } = useGetJobsQuery(workspaceId, { skip: !workspaceId })

  const [addMember] = useAddMemberMutation()
  const [createWatchlist] = useCreateWatchlistMutation()
  const [deleteWatchlist] = useDeleteWatchlistMutation()
  const [createAlert] = useCreateAlertMutation()
  const [deleteAlert] = useDeleteAlertMutation()
  const [retryJob] = useRetryJobMutation()

  const [inviteEmail, setInviteEmail] = useState('')
  const [watchlistName, setWatchlistName] = useState('')
  const [watchlistBase, setWatchlistBase] = useState('EUR')
  const [watchlistSymbols, setWatchlistSymbols] = useState('USD,GBP')
  const [alertPair, setAlertPair] = useState('USD')
  const [alertThreshold, setAlertThreshold] = useState('1.2')
  const [error, setError] = useState<string | null>(null)

  if (!me) {
    return (
      <div className="stack" aria-busy="true">
        <div className="skeleton" style={{ height: 180 }} />
      </div>
    )
  }

  if (!workspace) {
    return (
      <div className="card stack">
        <h1>No workspace yet</h1>
        <p>Something went wrong loading your workspaces. Reload the page.</p>
      </div>
    )
  }

  async function run(action: () => Promise<unknown>) {
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(apiErrorMessage(err))
    }
  }

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{workspace.name}</h1>
        <p className="page-head__lede">
          You are signed in as <strong>{me.user.displayName}</strong> with the{' '}
          <span className="chip">{workspace.role}</span> role in this workspace. Permissions are
          checked by the API on every request, so a member cannot delete what only an owner can.
        </p>
        {me.workspaces.length > 1 ? (
          <label className="field" style={{ maxWidth: 320 }}>
            <span>Workspace</span>
            <select
              className="select"
              value={workspace.id}
              onChange={(event) => dispatch(setActiveWorkspace(event.target.value))}
            >
              {me.workspaces.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name} ({entry.role})
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}

      <div className="grid grid--split">
        <section className="card stack">
          <div className="card__head">
            <h2 className="card__title">Members</h2>
          </div>
          <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
            {members?.members.map((member) => (
              <li key={member.userId} className="row">
                <span>
                  {member.displayName} · {member.email}
                </span>
                <span className="chip">{member.role}</span>
              </li>
            ))}
          </ul>
          {isOwner ? (
            <form
              className="row"
              onSubmit={(event) => {
                event.preventDefault()
                void run(async () => {
                  await addMember({ workspaceId, email: inviteEmail, role: 'member' }).unwrap()
                  setInviteEmail('')
                })
              }}
            >
              <label className="field" style={{ flex: 1 }}>
                <span>Invite by email</span>
                <input
                  className="input"
                  type="email"
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  placeholder="teammate@example.com"
                  required
                />
              </label>
              <button className="btn btn--primary" type="submit">
                Add member
              </button>
            </form>
          ) : (
            <p className="notice">Only an owner can invite or change members.</p>
          )}
        </section>

        <section className="card stack">
          <div className="card__head">
            <h2 className="card__title">Watchlists</h2>
          </div>
          <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
            {watchlists?.watchlists.map((entry) => (
              <li key={entry.id} className="row">
                <span>
                  {entry.name} · {entry.baseCurrency} vs {entry.symbols.join(', ')} · {entry.range}
                </span>
                {isOwner ? (
                  <button
                    className="btn btn--ghost btn--sm"
                    type="button"
                    onClick={() => void run(() => deleteWatchlist({ workspaceId, watchlistId: entry.id }).unwrap())}
                  >
                    Delete
                  </button>
                ) : null}
              </li>
            ))}
            {watchlists && watchlists.watchlists.length === 0 ? <li className="empty">None yet.</li> : null}
          </ul>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault()
              void run(async () => {
                await createWatchlist({
                  workspaceId,
                  name: watchlistName,
                  baseCurrency: watchlistBase,
                  symbols: watchlistSymbols
                    .split(',')
                    .map((symbol) => symbol.trim().toUpperCase())
                    .filter(Boolean),
                  range: '3M',
                }).unwrap()
                setWatchlistName('')
              })
            }}
          >
            <div className="row">
              <label className="field" style={{ flex: 1 }}>
                <span>Name</span>
                <input
                  className="input"
                  value={watchlistName}
                  onChange={(event) => setWatchlistName(event.target.value)}
                  required
                />
              </label>
              <label className="field" style={{ width: 90 }}>
                <span>Base</span>
                <input
                  className="input"
                  value={watchlistBase}
                  onChange={(event) => setWatchlistBase(event.target.value.toUpperCase())}
                  maxLength={3}
                />
              </label>
              <label className="field" style={{ flex: 1 }}>
                <span>Compare</span>
                <input
                  className="input"
                  value={watchlistSymbols}
                  onChange={(event) => setWatchlistSymbols(event.target.value)}
                  placeholder="USD,GBP"
                />
              </label>
            </div>
            <button className="btn btn--sm" type="submit">
              Save watchlist
            </button>
          </form>
        </section>
      </div>

      <div className="grid grid--split">
        <section className="card stack">
          <div className="card__head">
            <h2 className="card__title">Rate alerts</h2>
          </div>
          <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
            {alerts?.alerts.map((alert) => (
              <li key={alert.id} className="row">
                <span>
                  {alert.baseCurrency}/{alert.quoteCurrency} {alert.direction} {alert.threshold} ·{' '}
                  {alert.triggerCount} trigger{alert.triggerCount === 1 ? '' : 's'}
                  {alert.lastCheckedAt ? ' · checked by the last job run' : ' · not checked yet'}
                </span>
                {isOwner ? (
                  <button
                    className="btn btn--ghost btn--sm"
                    type="button"
                    onClick={() => void run(() => deleteAlert({ workspaceId, alertId: alert.id }).unwrap())}
                  >
                    Delete
                  </button>
                ) : null}
              </li>
            ))}
            {alerts && alerts.alerts.length === 0 ? <li className="empty">No alerts yet.</li> : null}
          </ul>
          <form
            className="row"
            onSubmit={(event) => {
              event.preventDefault()
              void run(async () => {
                await createAlert({
                  workspaceId,
                  baseCurrency: 'EUR',
                  quoteCurrency: alertPair.toUpperCase(),
                  direction: 'above',
                  threshold: Number(alertThreshold),
                }).unwrap()
              })
            }}
          >
            <label className="field" style={{ width: 110 }}>
              <span>EUR vs</span>
              <input
                className="input"
                value={alertPair}
                onChange={(event) => setAlertPair(event.target.value.toUpperCase())}
                maxLength={3}
              />
            </label>
            <label className="field" style={{ width: 130 }}>
              <span>Above</span>
              <input
                className="input"
                type="number"
                step="0.0001"
                value={alertThreshold}
                onChange={(event) => setAlertThreshold(event.target.value)}
              />
            </label>
            <button className="btn btn--sm" type="submit">
              Add alert
            </button>
          </form>
        </section>

        <section className="card stack">
          <div className="card__head">
            <h2 className="card__title">Ingestion jobs</h2>
          </div>
          <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
            {jobs?.jobs.map((job) => (
              <li key={job.id} className="row">
                <span>
                  {job.kind} · <strong>{job.status}</strong> · attempt {job.attempts}/{job.maxAttempts}
                  {job.lastError ? ` · ${job.lastError}` : ''}
                </span>
                {isOwner && (job.status === 'failed' || job.status === 'dead') ? (
                  <button
                    className="btn btn--ghost btn--sm"
                    type="button"
                    onClick={() => void run(() => retryJob({ workspaceId, jobId: job.id }).unwrap())}
                  >
                    Retry
                  </button>
                ) : null}
              </li>
            ))}
            {jobs && jobs.jobs.length === 0 ? <li className="empty">No job runs yet.</li> : null}
          </ul>
          <p className="notice">
            A scheduled job pulls the ECB reference rates into Postgres and checks every alert rule.
            Failed runs back off and land in a dead-letter state an owner can retry.
          </p>
        </section>
      </div>
    </div>
  )
}
