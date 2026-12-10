import { randomBytes, scrypt as scryptCb } from 'node:crypto'
import { promisify } from 'node:util'
import { Client } from 'pg'

const scrypt = promisify(scryptCb)
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? 'demo-password-2026'
const OWNER_EMAIL = 'owner@demo.fxlens.dev'
const MEMBER_EMAIL = 'member@demo.fxlens.dev'
const WORKSPACE_NAME = 'Demo workspace'

async function hashPassword(password) {
  const salt = randomBytes(16)
  const derived = await scrypt(password, salt, 64)
  return `scrypt$${salt.toString('base64')}$${derived.toString('base64')}`
}

async function upsertUser(client, email, displayName, passwordHash) {
  const { rows } = await client.query(
    `INSERT INTO users (email, password_hash, display_name, is_demo)
     VALUES ($1, $2, $3, true)
     ON CONFLICT (lower(email)) DO UPDATE
       SET password_hash = EXCLUDED.password_hash,
           display_name = EXCLUDED.display_name,
           is_demo = true
     RETURNING id`,
    [email, passwordHash, displayName],
  )
  return rows[0].id
}

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is required')
  process.exit(1)
}

const client = new Client({ connectionString: url })
await client.connect()
try {
  const passwordHash = await hashPassword(DEMO_PASSWORD)
  const ownerId = await upsertUser(client, OWNER_EMAIL, 'Demo Owner', passwordHash)
  const memberId = await upsertUser(client, MEMBER_EMAIL, 'Demo Member', passwordHash)

  // One workspace per demo run: anything the demo users could reach is this one.
  const existing = await client.query(
    `SELECT w.id FROM workspaces w
       JOIN memberships m ON m.workspace_id = w.id
      WHERE w.name = $1 AND m.user_id = $2`,
    [WORKSPACE_NAME, ownerId],
  )
  let workspaceId = existing.rows[0]?.id
  if (!workspaceId) {
    const created = await client.query('INSERT INTO workspaces (name, created_by) VALUES ($1, $2) RETURNING id', [
      WORKSPACE_NAME,
      ownerId,
    ])
    workspaceId = created.rows[0].id
  }

  // Anything else a demo user owns is leftover from an earlier demo run: drop it so
  // the shared account can only ever reach this one workspace.
  await client.query(
    `DELETE FROM workspaces WHERE created_by = ANY($1::uuid[]) AND id <> $2`,
    [[ownerId, memberId], workspaceId],
  )

  await client.query('DELETE FROM memberships WHERE workspace_id = $1', [workspaceId])
  await client.query('INSERT INTO memberships (workspace_id, user_id, role) VALUES ($1, $2, $3)', [
    workspaceId,
    ownerId,
    'owner',
  ])
  await client.query('INSERT INTO memberships (workspace_id, user_id, role) VALUES ($1, $2, $3)', [
    workspaceId,
    memberId,
    'member',
  ])

  // Reset everything a visitor can create or break.
  await client.query('DELETE FROM alert_events WHERE workspace_id = $1', [workspaceId])
  await client.query('DELETE FROM alert_rules WHERE workspace_id = $1', [workspaceId])
  await client.query('DELETE FROM saved_conversions WHERE workspace_id = $1', [workspaceId])
  await client.query('DELETE FROM watchlists WHERE workspace_id = $1', [workspaceId])
  await client.query('DELETE FROM job_runs WHERE workspace_id = $1', [workspaceId])

  await client.query(
    `INSERT INTO watchlists (workspace_id, name, base_currency, symbols, range_key, created_by)
     VALUES ($1, 'Majors', 'EUR', ARRAY['USD','GBP','JPY'], '3M', $2),
            ($1, 'Nordics', 'EUR', ARRAY['SEK','NOK','DKK'], '1Y', $2)`,
    [workspaceId, ownerId],
  )
  await client.query(
    `INSERT INTO saved_conversions (workspace_id, from_currency, to_currency, amount, note, created_by)
     VALUES ($1, 'EUR', 'USD', 2500, 'Quarterly invoice', $2),
            ($1, 'EUR', 'EGP', 12000, 'Cairo transfer', $2)`,
    [workspaceId, ownerId],
  )
  await client.query(
    `INSERT INTO alert_rules (workspace_id, base_currency, quote_currency, direction, threshold, created_by)
     VALUES ($1, 'EUR', 'USD', 'above', 1.10, $2),
            ($1, 'EUR', 'JPY', 'below', 165, $2)`,
    [workspaceId, ownerId],
  )

  console.log(
    JSON.stringify({
      seeded: true,
      workspaceId,
      users: [OWNER_EMAIL, MEMBER_EMAIL],
      password: DEMO_PASSWORD,
    }),
  )
} finally {
  await client.end()
}
