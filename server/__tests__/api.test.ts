// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest'
import { handleRequest } from '../app.js'
import type { Queryable } from '../db.js'

process.env.CRON_SECRET = 'test-cron-secret'

let pg: PGlite
let db: Queryable

beforeAll(async () => {
  pg = new PGlite()
  db = pg as unknown as Queryable
  const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8')
  await pg.exec(schema)
})

afterAll(async () => {
  await pg.close()
})

interface CallResult {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- assertions read arbitrary JSON shapes
  body: any
  status: number
  cookie: string | null
}

let ipCounter = 0

async function call(
  method: string,
  path: string,
  options: { body?: unknown; cookie?: string | null; ip?: string } = {},
): Promise<CallResult> {
  // Each call gets its own client address unless a test pins one, so the
  // per-IP sign-up limit does not leak between unrelated tests.
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-forwarded-for': options.ip ?? `10.0.${Math.floor(ipCounter / 250)}.${ipCounter++ % 250}`,
  }
  if (options.cookie) headers.cookie = options.cookie
  const response = await handleRequest(
    new Request(`https://fx-lens.test${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    }),
    { db },
  )
  const setCookie = response.headers.get('set-cookie')
  const text = await response.text()
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null,
    cookie: setCookie ? setCookie.split(';')[0] : null,
  }
}

async function register(email: string, password = 'correct-horse-battery') {
  const result = await call('POST', '/api/auth/register', {
    body: { email, password, displayName: email.split('@')[0] },
  })
  expect(result.status).toBe(201)
  return result.cookie as string
}

async function me(cookie: string) {
  const result = await call('GET', '/api/me', { cookie })
  expect(result.status).toBe(200)
  return result.body as { user: { id: string }; workspaces: { id: string; role: string }[] }
}

describe('authentication', () => {
  it('registers a user with a personal workspace they own', async () => {
    const cookie = await register('owner@example.com')
    const profile = await me(cookie)
    expect(profile.user.id).toBeTruthy()
    expect(profile.workspaces).toHaveLength(1)
    expect(profile.workspaces[0].role).toBe('owner')
  })

  it('rejects a duplicate email case-insensitively', async () => {
    const result = await call('POST', '/api/auth/register', {
      body: { email: 'OWNER@example.com', password: 'another-long-password' },
    })
    expect(result.status).toBe(409)
    expect(result.body.error.code).toBe('email_taken')
  })

  it('rejects a short password', async () => {
    const result = await call('POST', '/api/auth/register', { body: { email: 'short@example.com', password: 'abc' } })
    expect(result.status).toBe(400)
  })

  it('signs in with the right password and refuses the wrong one', async () => {
    const good = await call('POST', '/api/auth/login', {
      body: { email: 'owner@example.com', password: 'correct-horse-battery' },
    })
    expect(good.status).toBe(200)
    expect(good.cookie).toContain('sid=')

    const bad = await call('POST', '/api/auth/login', {
      body: { email: 'owner@example.com', password: 'not-the-password' },
    })
    expect(bad.status).toBe(401)
    expect(bad.body.error.code).toBe('invalid_credentials')
  })

  it('refuses /api/me without a session cookie', async () => {
    const result = await call('GET', '/api/me')
    expect(result.status).toBe(401)
  })

  it('invalidates the session on logout', async () => {
    const cookie = await register('logout@example.com')
    expect((await call('POST', '/api/auth/logout', { cookie })).status).toBe(200)
    expect((await call('GET', '/api/me', { cookie })).status).toBe(401)
  })
})

describe('sign-up abuse controls', () => {
  it('refuses more than five registrations from one address in an hour', async () => {
    const ip = '203.0.113.9'
    const statuses: number[] = []
    for (let index = 0; index < 6; index += 1) {
      const result = await call('POST', '/api/auth/register', {
        ip,
        body: { email: `burst${index}@example.com`, password: 'correct-horse-battery' },
      })
      statuses.push(result.status)
    }
    expect(statuses.slice(0, 5)).toEqual([201, 201, 201, 201, 201])
    expect(statuses[5]).toBe(429)
  })
})

describe('workspace isolation', () => {
  it('hides another workspace behind a 404, not a 403', async () => {
    const alice = await register('alice@example.com')
    const bob = await register('bob@example.com')
    const aliceWorkspace = (await me(alice)).workspaces[0].id

    const created = await call('POST', `/api/workspaces/${aliceWorkspace}/watchlists`, {
      cookie: alice,
      body: { name: 'Majors', baseCurrency: 'EUR', symbols: ['USD', 'GBP'], range: '3M' },
    })
    expect(created.status).toBe(201)

    const asBob = await call('GET', `/api/workspaces/${aliceWorkspace}/watchlists`, { cookie: bob })
    expect(asBob.status).toBe(404)
    expect(asBob.body.error.code).toBe('workspace_not_found')

    const writeAsBob = await call('POST', `/api/workspaces/${aliceWorkspace}/watchlists`, {
      cookie: bob,
      body: { name: 'Sneaky', baseCurrency: 'EUR', symbols: ['USD'] },
    })
    expect(writeAsBob.status).toBe(404)

    const asAlice = await call('GET', `/api/workspaces/${aliceWorkspace}/watchlists`, { cookie: alice })
    expect(asAlice.body.watchlists).toHaveLength(1)
  })

  it('keeps data of two workspaces apart even for the same user', async () => {
    const cookie = await register('multi@example.com')
    const first = (await me(cookie)).workspaces[0].id
    const second = (await call('POST', '/api/workspaces', { cookie, body: { name: 'Second' } })).body.workspace.id

    await call('POST', `/api/workspaces/${first}/watchlists`, {
      cookie,
      body: { name: 'One', baseCurrency: 'EUR', symbols: ['USD'] },
    })
    const other = await call('GET', `/api/workspaces/${second}/watchlists`, { cookie })
    expect(other.body.watchlists).toHaveLength(0)
  })
})

describe('roles are enforced on the server', () => {
  it('lets a member read but not delete an owner-only resource', async () => {
    const owner = await register('own@example.com')
    await register('mem@example.com')
    const workspaceId = (await me(owner)).workspaces[0].id

    const added = await call('POST', `/api/workspaces/${workspaceId}/members`, {
      cookie: owner,
      body: { email: 'mem@example.com', role: 'member' },
    })
    expect(added.status).toBe(201)

    const memberLogin = await call('POST', '/api/auth/login', {
      body: { email: 'mem@example.com', password: 'correct-horse-battery' },
    })
    const member = memberLogin.cookie as string
    const memberWorkspaces = (await me(member)).workspaces
    expect(memberWorkspaces).toHaveLength(2)
    expect(memberWorkspaces.find((w) => w.id === workspaceId)?.role).toBe('member')

    const alert = await call('POST', `/api/workspaces/${workspaceId}/alerts`, {
      cookie: member,
      body: { baseCurrency: 'EUR', quoteCurrency: 'USD', direction: 'above', threshold: 1.2 },
    })
    expect(alert.status).toBe(201)

    const forbidden = await call('DELETE', `/api/workspaces/${workspaceId}/alerts/${alert.body.alert.id}`, {
      cookie: member,
    })
    expect(forbidden.status).toBe(403)
    expect(forbidden.body.error.code).toBe('owner_required')

    const asOwner = await call('DELETE', `/api/workspaces/${workspaceId}/alerts/${alert.body.alert.id}`, {
      cookie: owner,
    })
    expect(asOwner.status).toBe(200)
  })

  it('stops a member from changing roles', async () => {
    const owner = await register('owner2@example.com')
    await register('member2@example.com')
    const workspaceId = (await me(owner)).workspaces[0].id
    await call('POST', `/api/workspaces/${workspaceId}/members`, {
      cookie: owner,
      body: { email: 'member2@example.com', role: 'member' },
    })
    const memberCookie = (
      await call('POST', '/api/auth/login', { body: { email: 'member2@example.com', password: 'correct-horse-battery' } })
    ).cookie as string
    const memberId = (await me(memberCookie)).user.id

    const attempt = await call('PATCH', `/api/workspaces/${workspaceId}/members/${memberId}`, {
      cookie: memberCookie,
      body: { role: 'owner' },
    })
    expect(attempt.status).toBe(403)
  })
})

describe('background job with retries', () => {
  it('records a failed run, then succeeds on retry and evaluates alerts', async () => {
    const cookie = await register('jobs@example.com')
    const workspaceId = (await me(cookie)).workspaces[0].id
    await call('POST', `/api/workspaces/${workspaceId}/alerts`, {
      cookie,
      body: { baseCurrency: 'EUR', quoteCurrency: 'USD', direction: 'above', threshold: 1.0 },
    })

    const failing = vi.fn().mockResolvedValue(new Response('boom', { status: 500 }))
    vi.stubGlobal('fetch', failing)
    const first = await call('POST', '/api/cron/ingest', { body: {}, cookie })
    expect(first.status).toBe(401) // cron needs the secret header

    const runWithSecret = await handleRequest(
      new Request('https://fx-lens.test/api/cron/ingest', {
        method: 'POST',
        headers: { 'x-cron-secret': 'test-cron-secret' },
      }),
      { db },
    )
    expect(runWithSecret.status).toBe(200)

    const jobs = await call('GET', `/api/workspaces/${workspaceId}/jobs`, { cookie })
    expect(jobs.body.jobs[0].status).toBe('failed')
    expect(jobs.body.jobs[0].attempts).toBe(1)
    expect(jobs.body.jobs[0].lastError).toContain('500')

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ date: '2026-12-10', base: 'EUR', rates: { USD: 1.088 } }), { status: 200 }),
      ),
    )
    const retry = await call('POST', `/api/workspaces/${workspaceId}/jobs/${jobs.body.jobs[0].id}/retry`, { cookie })
    expect(retry.status).toBe(200)

    const second = await handleRequest(
      new Request('https://fx-lens.test/api/cron/ingest', {
        method: 'POST',
        headers: { 'x-cron-secret': 'test-cron-secret' },
      }),
      { db },
    )
    expect(second.status).toBe(200)

    const alerts = await call('GET', `/api/workspaces/${workspaceId}/alerts`, { cookie })
    expect(alerts.body.alerts[0].triggerCount).toBe(1)
    expect(alerts.body.alerts[0].lastCheckedAt).toBeTruthy()
    vi.unstubAllGlobals()
  })
})

describe('dead-letter behaviour', () => {
  it('parks a job that exhausts its attempts and leaves it parked', async () => {
    const cookie = await register('deadletter@example.com')
    const workspaceId = (await me(cookie)).workspaces[0].id

    const failing = vi.fn().mockResolvedValue(new Response('boom', { status: 500 }))
    vi.stubGlobal('fetch', failing)

    // One attempt is enough to reach the ceiling for this row, so the test does
    // not have to wait out the backoff schedule.
    await db.query(
      `INSERT INTO job_runs (kind, status, payload, max_attempts, scheduled_for)
       VALUES ('ingest_rates', 'queued', '{}', 1, now())`,
    )

    const run = () =>
      handleRequest(
        new Request('https://fx-lens.test/api/cron/ingest', {
          method: 'POST',
          headers: { 'x-cron-secret': 'test-cron-secret' },
        }),
        { db },
      )

    expect((await run()).status).toBe(200)

    const parked = await db.query<{ status: string; attempts: number }>(
      `SELECT status, attempts FROM job_runs WHERE max_attempts = 1`,
    )
    expect(parked.rows[0].status).toBe('dead')
    const attemptsWhenDead = parked.rows[0].attempts

    // A later cron tick must not resurrect it.
    expect((await run()).status).toBe(200)
    const after = await db.query<{ status: string; attempts: number }>(
      `SELECT status, attempts FROM job_runs WHERE max_attempts = 1`,
    )
    expect(after.rows[0].status).toBe('dead')
    expect(after.rows[0].attempts).toBe(attemptsWhenDead)

    const jobs = await call('GET', `/api/workspaces/${workspaceId}/jobs`, { cookie })
    expect(jobs.status).toBe(200)
    vi.unstubAllGlobals()
  })
})
