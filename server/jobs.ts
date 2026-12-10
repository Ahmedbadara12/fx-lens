import type { Queryable } from './db.js'

const FRANKFURTER = 'https://api.frankfurter.dev/v1'
const MAX_ATTEMPTS = 5

export interface JobResult {
  queued: number
  processed: number
}

/** Backoff in seconds: 30s, 2m, 8m, 32m — the same shape the client uses, decided on the server. */
export function backoffSeconds(attempts: number): number {
  return 30 * Math.pow(4, Math.max(0, attempts - 1))
}

export async function enqueueJob(
  db: Queryable,
  kind: string,
  payload: Record<string, unknown> = {},
  workspaceId: string | null = null,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO job_runs (kind, status, payload, workspace_id, max_attempts)
     VALUES ($1, 'queued', $2, $3, $4) RETURNING id`,
    [kind, JSON.stringify(payload), workspaceId, MAX_ATTEMPTS],
  )
  return rows[0].id
}

export async function ingestRates(db: Queryable): Promise<number> {
  await enqueueJob(db, 'ingest_rates', { source: 'frankfurter' })
  return 1
}

interface JobRow {
  id: string
  kind: string
  attempts: number
  max_attempts: number
  payload: Record<string, unknown>
}

export async function runQueuedJobs(db: Queryable, limit = 5): Promise<number> {
  const { rows } = await db.query<JobRow>(
    `SELECT id, kind, attempts, max_attempts, payload
       FROM job_runs
      WHERE status = 'queued' AND scheduled_for <= now() AND attempts < max_attempts
      ORDER BY scheduled_for
      LIMIT $1`,
    [limit],
  )
  let processed = 0
  for (const job of rows) {
    await db.query(`UPDATE job_runs SET status = 'running', started_at = now(), attempts = attempts + 1 WHERE id = $1`, [
      job.id,
    ])
    try {
      if (job.kind === 'ingest_rates') await runIngestRates(db)
      else throw new Error(`Unknown job kind: ${job.kind}`)
      await db.query(`UPDATE job_runs SET status = 'succeeded', finished_at = now(), last_error = NULL WHERE id = $1`, [
        job.id,
      ])
      processed += 1
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const attempts = job.attempts + 1
      const dead = attempts >= job.max_attempts
      await db.query(
        `UPDATE job_runs
            SET status = $2,
                last_error = $3,
                finished_at = now(),
                scheduled_for = now() + ($4 || ' seconds')::interval
          WHERE id = $1`,
        [job.id, dead ? 'dead' : 'failed', message, String(backoffSeconds(attempts))],
      )
      if (dead) {
        await db.query(
          `UPDATE job_runs SET status = 'queued', attempts = 0, scheduled_for = now() WHERE id = $1`,
          [],
        ).catch(() => undefined)
      }
    }
  }
  return processed
}

async function runIngestRates(db: Queryable): Promise<void> {
  const response = await fetch(`${FRANKFURTER}/latest?base=EUR`)
  if (!response.ok) throw new Error(`Frankfurter responded ${response.status}`)
  const payload = (await response.json()) as { date: string; base: string; rates: Record<string, number> }
  if (!payload?.rates || !payload.date) throw new Error('Unexpected payload from Frankfurter')
  await db.query(
    `INSERT INTO rate_snapshots (rate_date, base, rates, fetched_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (rate_date, base) DO UPDATE SET rates = EXCLUDED.rates, fetched_at = now()`,
    [payload.date, payload.base, JSON.stringify(payload.rates)],
  )
  await evaluateAlerts(db, payload.rates)
}

async function evaluateAlerts(db: Queryable, rates: Record<string, number>): Promise<void> {
  const { rows } = await db.query<{
    id: string
    workspace_id: string
    quote_currency: string
    direction: 'above' | 'below'
    threshold: string
  }>(`SELECT id, workspace_id, quote_currency, direction, threshold FROM alert_rules WHERE active = true`)

  for (const rule of rows) {
    const rate = rates[rule.quote_currency]
    if (typeof rate !== 'number') continue
    const threshold = Number(rule.threshold)
    const crossed = rule.direction === 'above' ? rate >= threshold : rate <= threshold
    await db.query('UPDATE alert_rules SET last_checked_at = now() WHERE id = $1', [rule.id])
    if (!crossed) continue
    const recent = await db.query(
      `SELECT 1 FROM alert_events WHERE rule_id = $1 AND triggered_at > now() - interval '1 day'`,
      [rule.id],
    )
    if (recent.rows.length > 0) continue
    await db.query(
      'INSERT INTO alert_events (rule_id, workspace_id, observed_rate) VALUES ($1, $2, $3)',
      [rule.id, rule.workspace_id, rate],
    )
  }
}
