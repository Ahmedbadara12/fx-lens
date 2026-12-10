import type { Queryable } from './db.js'
import { withTransaction } from './db.js'
import {
  ApiError,
  Router,
  asNumber,
  asOptionalString,
  asString,
  assertSameOrigin,
  json,
  readJson,
  requireUser,
  type Ctx,
} from './http.js'
import {
  clearedSessionCookie,
  createSession,
  deleteSession,
  hashPassword,
  readSessionCookie,
  sessionCookie,
  userForToken,
  verifyPassword,
} from './auth.js'
import { ingestRates, runQueuedJobs } from './jobs.js'

const router = new Router()

const MAX_LOGIN_ATTEMPTS = 10
const LOGIN_WINDOW_MINUTES = 15
const MAX_REGISTRATIONS_PER_HOUR = 5
const SESSION_MAX_AGE = 30 * 24 * 60 * 60

export type Role = 'owner' | 'member'

interface Membership {
  workspaceId: string
  role: Role
}

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return req.headers.get('x-real-ip') ?? 'unknown'
}

async function requireMembership(db: Queryable, userId: string, workspaceId: string): Promise<Membership> {
  const { rows } = await db.query<{ role: Role }>(
    'SELECT role FROM memberships WHERE workspace_id = $1 AND user_id = $2',
    [workspaceId, userId],
  )
  const row = rows[0]
  // Non-members get 404 rather than 403 so workspace ids cannot be probed.
  if (!row) throw new ApiError(404, 'workspace_not_found', 'Workspace not found')
  return { workspaceId, role: row.role }
}

async function requireOwner(db: Queryable, userId: string, workspaceId: string): Promise<Membership> {
  const membership = await requireMembership(db, userId, workspaceId)
  if (membership.role !== 'owner') {
    throw new ApiError(403, 'owner_required', 'Only a workspace owner can do this')
  }
  return membership
}

function serialiseWorkspace(row: { id: string; name: string; role: Role; member_count: string | number }) {
  return { id: row.id, name: row.name, role: row.role, memberCount: Number(row.member_count) }
}

// ---------------------------------------------------------------- auth routes

router.add('POST', '/api/auth/register', async (ctx) => {
  assertSameOrigin(ctx.req)
  const body = ctx.body as { email?: string; password?: string; displayName?: string }
  const email = asString(body.email, 'email').toLowerCase()
  const password = asString(body.password, 'password')
  const displayName = asOptionalString(body.displayName) ?? email.split('@')[0]
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ApiError(400, 'invalid_email', 'Enter a valid email address')
  if (password.length < 10) throw new ApiError(400, 'weak_password', 'Password must be at least 10 characters')

  const ip = clientIp(ctx.req)
  const recent = await ctx.db.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM login_attempts
      WHERE ip = $1 AND attempted_at > now() - interval '1 hour'`,
    [ip],
  )
  if (Number(recent.rows[0]?.count ?? '0') >= MAX_REGISTRATIONS_PER_HOUR) {
    throw new ApiError(429, 'too_many_registrations', 'Too many sign-ups from this network. Try again later.')
  }
  await ctx.db.query('INSERT INTO login_attempts (email, ip, succeeded) VALUES ($1, $2, true)', [email, ip])

  const passwordHash = await hashPassword(password)
  const created = await withTransaction(ctx.db, async (tx) => {
    const existing = await tx.query('SELECT 1 FROM users WHERE lower(email) = $1', [email])
    if (existing.rows.length > 0) throw new ApiError(409, 'email_taken', 'An account with that email already exists')
    const { rows } = await tx.query<{ id: string; email: string; display_name: string }>(
      'INSERT INTO users (email, password_hash, display_name) VALUES ($1, $2, $3) RETURNING id, email, display_name',
      [email, passwordHash, displayName],
    )
    const user = rows[0]
    const workspace = await tx.query<{ id: string }>(
      'INSERT INTO workspaces (name, created_by) VALUES ($1, $2) RETURNING id',
      [`${displayName}'s workspace`, user.id],
    )
    await tx.query('INSERT INTO memberships (workspace_id, user_id, role) VALUES ($1, $2, $3)', [
      workspace.rows[0].id,
      user.id,
      'owner',
    ])
    return user
  })

  const session = await createSession(ctx.db, created.id)
  return json(
    { user: { id: created.id, email: created.email, displayName: created.display_name } },
    201,
    { 'set-cookie': sessionCookie(session.token, SESSION_MAX_AGE) },
  )
}, { auth: false })

router.add('POST', '/api/auth/login', async (ctx) => {
  assertSameOrigin(ctx.req)
  const body = ctx.body as { email?: string; password?: string }
  const email = asString(body.email, 'email').toLowerCase()
  const password = asString(body.password, 'password')
  const ip = clientIp(ctx.req)

  const attempts = await ctx.db.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM login_attempts
      WHERE lower(email) = $1 AND succeeded = false AND attempted_at > now() - ($2 || ' minutes')::interval`,
    [email, String(LOGIN_WINDOW_MINUTES)],
  )
  if (Number(attempts.rows[0]?.count ?? '0') >= MAX_LOGIN_ATTEMPTS) {
    throw new ApiError(429, 'too_many_attempts', 'Too many failed sign-in attempts. Try again later.')
  }

  const { rows } = await ctx.db.query<{ id: string; email: string; display_name: string; password_hash: string }>(
    'SELECT id, email, display_name, password_hash FROM users WHERE lower(email) = $1',
    [email],
  )
  const user = rows[0]
  const ok = user ? await verifyPassword(password, user.password_hash) : false
  await ctx.db.query('INSERT INTO login_attempts (email, ip, succeeded) VALUES ($1, $2, $3)', [email, ip, ok])
  if (!ok || !user) throw new ApiError(401, 'invalid_credentials', 'Email or password is incorrect')

  const session = await createSession(ctx.db, user.id)
  return json(
    { user: { id: user.id, email: user.email, displayName: user.display_name } },
    200,
    { 'set-cookie': sessionCookie(session.token, SESSION_MAX_AGE) },
  )
}, { auth: false })

router.add('POST', '/api/auth/logout', async (ctx) => {
  assertSameOrigin(ctx.req)
  if (ctx.token) await deleteSession(ctx.db, ctx.token)
  return json({ ok: true }, 200, { 'set-cookie': clearedSessionCookie() })
}, { auth: false })

router.add('GET', '/api/me', async (ctx) => {
  const user = requireUser(ctx)
  const { rows } = await ctx.db.query<{ id: string; name: string; role: Role; member_count: string }>(
    `SELECT w.id, w.name, m.role, count(m2.user_id)::text AS member_count
       FROM workspaces w
       JOIN memberships m ON m.workspace_id = w.id AND m.user_id = $1
       JOIN memberships m2 ON m2.workspace_id = w.id
      GROUP BY w.id, w.name, m.role
      ORDER BY w.created_at`,
    [user.id],
  )
  return json({ user, workspaces: rows.map(serialiseWorkspace) })
})

// ---------------------------------------------------------- workspace routes

router.add('POST', '/api/workspaces', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  const body = ctx.body as { name?: string }
  const name = asString(body.name, 'name')
  const workspace = await withTransaction(ctx.db, async (tx) => {
    const { rows } = await tx.query<{ id: string; name: string }>(
      'INSERT INTO workspaces (name, created_by) VALUES ($1, $2) RETURNING id, name',
      [name, user.id],
    )
    await tx.query('INSERT INTO memberships (workspace_id, user_id, role) VALUES ($1, $2, $3)', [
      rows[0].id,
      user.id,
      'owner',
    ])
    return rows[0]
  })
  return json({ workspace: { id: workspace.id, name: workspace.name, role: 'owner', memberCount: 1 } }, 201)
})

router.add('GET', '/api/workspaces/:workspaceId/members', async (ctx) => {
  const user = requireUser(ctx)
  await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  const { rows } = await ctx.db.query<{ user_id: string; email: string; display_name: string; role: Role; created_at: string }>(
    `SELECT m.user_id, u.email, u.display_name, m.role, m.created_at
       FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.workspace_id = $1
      ORDER BY m.created_at`,
    [ctx.params.workspaceId],
  )
  return json({
    members: rows.map((row) => ({
      userId: row.user_id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      joinedAt: row.created_at,
    })),
  })
})

router.add('POST', '/api/workspaces/:workspaceId/members', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  await requireOwner(ctx.db, user.id, ctx.params.workspaceId)
  const body = ctx.body as { email?: string; role?: string }
  const email = asString(body.email, 'email').toLowerCase()
  const role: Role = body.role === 'owner' ? 'owner' : 'member'
  const { rows } = await ctx.db.query<{ id: string; display_name: string; is_demo: boolean }>(
    'SELECT id, display_name, is_demo FROM users WHERE lower(email) = $1',
    [email],
  )
  const invitee = rows[0]
  if (!invitee) throw new ApiError(404, 'user_not_found', 'No account with that email. Ask them to register first.')
  if (invitee.is_demo) {
    throw new ApiError(403, 'demo_account', 'The shared demo account cannot join a real workspace')
  }
  await ctx.db.query(
    `INSERT INTO memberships (workspace_id, user_id, role) VALUES ($1, $2, $3)
     ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
    [ctx.params.workspaceId, invitee.id, role],
  )
  return json({ member: { userId: invitee.id, email, displayName: invitee.display_name, role } }, 201)
})

router.add('PATCH', '/api/workspaces/:workspaceId/members/:userId', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  await requireOwner(ctx.db, user.id, ctx.params.workspaceId)
  const body = ctx.body as { role?: string }
  const role: Role = body.role === 'owner' ? 'owner' : 'member'
  const { rows } = await ctx.db.query(
    'UPDATE memberships SET role = $3 WHERE workspace_id = $1 AND user_id = $2 RETURNING user_id',
    [ctx.params.workspaceId, ctx.params.userId, role],
  )
  if (rows.length === 0) throw new ApiError(404, 'member_not_found', 'Member not found')
  return json({ ok: true, role })
})

router.add('DELETE', '/api/workspaces/:workspaceId/members/:userId', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  await requireOwner(ctx.db, user.id, ctx.params.workspaceId)
  if (ctx.params.userId === user.id) throw new ApiError(400, 'cannot_remove_self', 'You cannot remove yourself')
  const { rows } = await ctx.db.query(
    'DELETE FROM memberships WHERE workspace_id = $1 AND user_id = $2 RETURNING user_id',
    [ctx.params.workspaceId, ctx.params.userId],
  )
  if (rows.length === 0) throw new ApiError(404, 'member_not_found', 'Member not found')
  return json({ ok: true })
})

// ----------------------------------------------------------- watchlist routes

const RANGES = new Set(['1M', '3M', '6M', '1Y', '3Y'])

router.add('GET', '/api/workspaces/:workspaceId/watchlists', async (ctx) => {
  const user = requireUser(ctx)
  await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  const { rows } = await ctx.db.query(
    `SELECT id, name, base_currency, symbols, range_key, created_by, created_at, updated_at
       FROM watchlists WHERE workspace_id = $1 ORDER BY created_at`,
    [ctx.params.workspaceId],
  )
  return json({ watchlists: rows.map(mapWatchlist) })
})

router.add('POST', '/api/workspaces/:workspaceId/watchlists', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  const body = ctx.body as { name?: string; baseCurrency?: string; symbols?: unknown; range?: string }
  const name = asString(body.name, 'name')
  const baseCurrency = asString(body.baseCurrency, 'baseCurrency').toUpperCase()
  if (!Array.isArray(body.symbols) || body.symbols.length === 0) {
    throw new ApiError(400, 'invalid_symbols', 'Pick at least one currency to compare')
  }
  const symbols = body.symbols.map((s) => String(s).toUpperCase())
  if (symbols.length > 6) throw new ApiError(400, 'too_many_symbols', 'Compare at most six currencies')
  const range = body.range && RANGES.has(body.range) ? body.range : '3M'
  const { rows } = await ctx.db.query(
    `INSERT INTO watchlists (workspace_id, name, base_currency, symbols, range_key, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, name, base_currency, symbols, range_key, created_by, created_at, updated_at`,
    [ctx.params.workspaceId, name, baseCurrency, symbols, range, user.id],
  )
  return json({ watchlist: mapWatchlist(rows[0]) }, 201)
})

router.add('DELETE', '/api/workspaces/:workspaceId/watchlists/:watchlistId', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  const membership = await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  const { rows } = await ctx.db.query<{ created_by: string }>(
    'SELECT created_by FROM watchlists WHERE id = $1 AND workspace_id = $2',
    [ctx.params.watchlistId, ctx.params.workspaceId],
  )
  if (rows.length === 0) throw new ApiError(404, 'watchlist_not_found', 'Watchlist not found')
  if (membership.role !== 'owner' && rows[0].created_by !== user.id) {
    throw new ApiError(403, 'forbidden', 'Only the owner or the creator can delete this watchlist')
  }
  await ctx.db.query('DELETE FROM watchlists WHERE id = $1', [ctx.params.watchlistId])
  return json({ ok: true })
})

function mapWatchlist(row: Record<string, unknown>) {
  return {
    id: row.id as string,
    name: row.name as string,
    baseCurrency: row.base_currency as string,
    symbols: row.symbols as string[],
    range: row.range_key as string,
    createdBy: row.created_by as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }
}

// ---------------------------------------------------------- conversion routes

router.add('GET', '/api/workspaces/:workspaceId/conversions', async (ctx) => {
  const user = requireUser(ctx)
  await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  const { rows } = await ctx.db.query(
    `SELECT id, from_currency, to_currency, amount, note, created_by, created_at
       FROM saved_conversions WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [ctx.params.workspaceId],
  )
  return json({
    conversions: rows.map((row) => ({
      id: row.id,
      fromCurrency: row.from_currency,
      toCurrency: row.to_currency,
      amount: Number(row.amount),
      note: row.note,
      createdBy: row.created_by,
      createdAt: row.created_at,
    })),
  })
})

router.add('POST', '/api/workspaces/:workspaceId/conversions', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  const body = ctx.body as { fromCurrency?: string; toCurrency?: string; amount?: unknown; note?: string }
  const fromCurrency = asString(body.fromCurrency, 'fromCurrency').toUpperCase()
  const toCurrency = asString(body.toCurrency, 'toCurrency').toUpperCase()
  const amount = asNumber(body.amount, 'amount')
  if (amount <= 0) throw new ApiError(400, 'invalid_amount', 'Amount must be greater than zero')
  const { rows } = await ctx.db.query(
    `INSERT INTO saved_conversions (workspace_id, from_currency, to_currency, amount, note, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, from_currency, to_currency, amount, note, created_by, created_at`,
    [ctx.params.workspaceId, fromCurrency, toCurrency, amount, asOptionalString(body.note), user.id],
  )
  const row = rows[0]
  return json(
    {
      conversion: {
        id: row.id,
        fromCurrency: row.from_currency,
        toCurrency: row.to_currency,
        amount: Number(row.amount),
        note: row.note,
        createdBy: row.created_by,
        createdAt: row.created_at,
      },
    },
    201,
  )
})

// -------------------------------------------------------------- alert routes

router.add('GET', '/api/workspaces/:workspaceId/alerts', async (ctx) => {
  const user = requireUser(ctx)
  await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  const { rows } = await ctx.db.query(
    `SELECT a.id, a.base_currency, a.quote_currency, a.direction, a.threshold, a.active,
            a.last_checked_at, a.created_at,
            (SELECT count(*)::int FROM alert_events e WHERE e.rule_id = a.id) AS trigger_count
       FROM alert_rules a WHERE a.workspace_id = $1 ORDER BY a.created_at DESC`,
    [ctx.params.workspaceId],
  )
  return json({
    alerts: rows.map((row) => ({
      id: row.id,
      baseCurrency: row.base_currency,
      quoteCurrency: row.quote_currency,
      direction: row.direction,
      threshold: Number(row.threshold),
      active: row.active,
      lastCheckedAt: row.last_checked_at,
      createdAt: row.created_at,
      triggerCount: Number(row.trigger_count),
    })),
  })
})

router.add('POST', '/api/workspaces/:workspaceId/alerts', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  const body = ctx.body as { baseCurrency?: string; quoteCurrency?: string; direction?: string; threshold?: unknown }
  const baseCurrency = asString(body.baseCurrency, 'baseCurrency').toUpperCase()
  const quoteCurrency = asString(body.quoteCurrency, 'quoteCurrency').toUpperCase()
  const direction = body.direction === 'below' ? 'below' : 'above'
  const threshold = asNumber(body.threshold, 'threshold')
  if (threshold <= 0) throw new ApiError(400, 'invalid_threshold', 'Threshold must be greater than zero')
  const { rows } = await ctx.db.query(
    `INSERT INTO alert_rules (workspace_id, base_currency, quote_currency, direction, threshold, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, base_currency, quote_currency, direction, threshold, active, last_checked_at, created_at`,
    [ctx.params.workspaceId, baseCurrency, quoteCurrency, direction, threshold, user.id],
  )
  const row = rows[0]
  return json(
    {
      alert: {
        id: row.id,
        baseCurrency: row.base_currency,
        quoteCurrency: row.quote_currency,
        direction: row.direction,
        threshold: Number(row.threshold),
        active: row.active,
        lastCheckedAt: row.last_checked_at,
        createdAt: row.created_at,
        triggerCount: 0,
      },
    },
    201,
  )
})

router.add('PATCH', '/api/workspaces/:workspaceId/alerts/:alertId', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  const body = ctx.body as { active?: boolean; threshold?: unknown }
  const threshold = body.threshold === undefined ? null : asNumber(body.threshold, 'threshold')
  const { rows } = await ctx.db.query(
    `UPDATE alert_rules
        SET active = COALESCE($3, active),
            threshold = COALESCE($4, threshold)
      WHERE id = $1 AND workspace_id = $2
      RETURNING id, active, threshold`,
    [ctx.params.alertId, ctx.params.workspaceId, typeof body.active === 'boolean' ? body.active : null, threshold],
  )
  if (rows.length === 0) throw new ApiError(404, 'alert_not_found', 'Alert not found')
  return json({ alert: { id: rows[0].id, active: rows[0].active, threshold: Number(rows[0].threshold) } })
})

router.add('DELETE', '/api/workspaces/:workspaceId/alerts/:alertId', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  const membership = await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  if (membership.role !== 'owner') throw new ApiError(403, 'owner_required', 'Only a workspace owner can delete alerts')
  const { rows } = await ctx.db.query(
    'DELETE FROM alert_rules WHERE id = $1 AND workspace_id = $2 RETURNING id',
    [ctx.params.alertId, ctx.params.workspaceId],
  )
  if (rows.length === 0) throw new ApiError(404, 'alert_not_found', 'Alert not found')
  return json({ ok: true })
})

// --------------------------------------------------------------- job routes

router.add('GET', '/api/workspaces/:workspaceId/jobs', async (ctx) => {
  const user = requireUser(ctx)
  await requireMembership(ctx.db, user.id, ctx.params.workspaceId)
  const { rows } = await ctx.db.query(
    `SELECT id, kind, status, attempts, max_attempts, last_error, scheduled_for, started_at, finished_at, created_at
       FROM job_runs WHERE workspace_id = $1 OR workspace_id IS NULL
      ORDER BY created_at DESC LIMIT 25`,
    [ctx.params.workspaceId],
  )
  return json({
    jobs: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      status: row.status,
      attempts: Number(row.attempts),
      maxAttempts: Number(row.max_attempts),
      lastError: row.last_error,
      scheduledFor: row.scheduled_for,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      createdAt: row.created_at,
    })),
  })
})

router.add('POST', '/api/workspaces/:workspaceId/jobs/:jobId/retry', async (ctx) => {
  assertSameOrigin(ctx.req)
  const user = requireUser(ctx)
  await requireOwner(ctx.db, user.id, ctx.params.workspaceId)
  const { rows } = await ctx.db.query(
    `UPDATE job_runs
        SET status = 'queued', attempts = 0, last_error = NULL, scheduled_for = now()
      WHERE id = $1 AND status IN ('failed', 'dead')
      RETURNING id`,
    [ctx.params.jobId],
  )
  if (rows.length === 0) throw new ApiError(409, 'not_retryable', 'Only failed jobs can be retried')
  return json({ ok: true })
})

// ------------------------------------------------------------------ cron

router.add('POST', '/api/cron/ingest', async (ctx) => {
  const expected = process.env.CRON_SECRET
  const headerSecret = ctx.req.headers.get('x-cron-secret')
  const bearer = ctx.req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? null
  const presented = headerSecret ?? bearer
  if (!expected || presented !== expected) throw new ApiError(401, 'unauthorized', 'Invalid cron secret')
  const queued = await ingestRates(ctx.db)
  const processed = await runQueuedJobs(ctx.db)
  return json({ queued, processed })
}, { auth: false })

// ---------------------------------------------------------------- dispatch

export interface AppOptions {
  db: Queryable
}

export async function handleRequest(req: Request, options: AppOptions): Promise<Response> {
  const url = new URL(req.url)
  try {
    const match = router.match(req.method, url.pathname)
    if (!match) return json({ error: { code: 'not_found', message: 'Not found' } }, 404)

    const token = readSessionCookie(req.headers.get('cookie'))
    const user = token ? await userForToken(options.db, token) : null
    if (match.route.auth && !user) {
      return json({ error: { code: 'unauthenticated', message: 'Sign in required' } }, 401)
    }

    const method = req.method
    const body = method === 'GET' || method === 'HEAD' ? {} : await readJson(req)
    const ctx: Ctx = {
      db: options.db,
      req,
      url,
      params: match.params,
      body,
      user,
      token,
    }
    return await match.route.handler(ctx)
  } catch (error) {
    if (error instanceof ApiError) {
      return json({ error: { code: error.code, message: error.message, details: error.details } }, error.status)
    }
    console.error('unhandled api error', error)
    return json({ error: { code: 'internal_error', message: 'Something went wrong' } }, 500)
  }
}

export { router }
