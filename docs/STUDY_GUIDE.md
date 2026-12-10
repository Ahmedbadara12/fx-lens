# FX Lens — study guide

Read this before an interview about this project. It explains what the app does, why each library is
there, and the two hard problems (the job queue with retries and a dead-letter state, and keeping the
chart, table and URL in agreement). Section 9 is the interview Q&A; section 10 is the list of things
that are still weak, so nobody catches you out.

Live: https://fx-lens-ahmedbadara12s-projects.vercel.app
Demo: `owner@demo.fxlens.dev` / `demo-password-2026` (and `member@demo.fxlens.dev` for the same board)

---

## 1. What it is, in one paragraph

FX Lens is a currency workspace. You pick a base currency and a set of quote currencies, and the app
shows the latest rates, a historical chart, and a table of changes over a range; you can convert an
amount and save the conversion, and you can set alert rules ("tell me when EUR/USD goes above 1.10").
Those alerts are not evaluated in the browser: a scheduled server job pulls rates from a public API,
writes a snapshot, and checks every active rule, recording an event when one crosses. The job queue has
attempts, exponential backoff and a dead-letter state, and the workspace UI lists the runs so you can
see a failure and retry it.

## 2. The 90-second pitch

> "It's a currency dashboard with a real backend. The interesting part is not the chart, it's the job
> queue behind the alerts. A cron hits the API once a day, which enqueues an ingest job; the runner
> claims queued jobs, calls Frankfurter, stores a rate snapshot and evaluates every active alert rule.
> A failing job is retried with backoff and, after five attempts, parked as dead so it stops consuming
> the queue and a person can look at it, and the workspace page shows the run history with a retry
> button. On the client, every read goes through RTK Query with tag-based cache invalidation, the
> filter state is the URL, so a view can be shared or reloaded, and the chart, table and summary stats
> are all derived from one timeseries response instead of three separate requests."

## 3. Architecture

```
Browser
  React + Redux Toolkit
    fxApi (RTK Query)   currencies, latest rates, timeseries - cached, de-duplicated
    filters slice       base currency, symbols, range, chart mode, search (mirrored into the URL)
    workspace slice     selected workspace
    accountApi          auth, watchlists, saved conversions, alerts, jobs
  Recharts              the chart (line, indexed or percent-change mode)
        │  /api/*  (session cookie)
        ▼
Vercel Function (api/index.ts → server/app.ts)
  auth, workspaces, memberships, watchlists, saved conversions, alerts, jobs
  jobs.ts   enqueue, run with backoff, dead-letter, ingest rates, evaluate alerts
        │
        ▼
Postgres (Neon, free tier)
  users, sessions, workspaces, memberships, watchlists, saved_conversions,
  alert_rules, alert_events, rate_snapshots, job_runs, login_attempts
        ▲
        │  daily cron (vercel.json) → POST /api/cron/ingest (x-cron-secret)
```

## 4. Every dependency, and why

| Dependency | Why it is here | What I rejected, and why |
| --- | --- | --- |
| React 18 + TypeScript strict | Typed data from three APIs into one chart and table | Vue/Svelte: smaller hiring pool here |
| Vite | Fast dev loop; `tsc -b && vite build` fails on type errors | CRA (unmaintained) |
| Redux Toolkit | Filter state is shared by chart, table, stats and URL sync; RTK gives one place for it | Context (re-renders the chart on every keystroke), Zustand (fine, but RTK Query comes from the same package and shares the store) |
| RTK Query | Cache, de-duplication, loading and error states for every read, with tag invalidation | Hand-rolled `useEffect` + fetch (the classic source of race conditions), React Query (would mean two state systems) |
| Recharts | Declarative SVG charts that work with React state; responsive container | Chart.js (canvas, imperative), D3 alone (too low level for this scope) |
| React Router 6 | Overview, currency detail, sign in, register, workspace | — |
| react-hook-form + Zod | The converter and auth forms validate without re-rendering per keystroke | Controlled forms |
| `pg` | Plain SQL, no ORM; the job queue logic is readable SQL | Prisma (heavier cold start), Drizzle |
| Vercel Functions + cron | One function for the API, a scheduled call for ingest, no server to keep alive | A Node process with `node-cron` (a second thing to host), GitHub Actions cron (works, but a separate surface to debug) |
| Node `scrypt` | Memory-hard hashing with no native build step | bcrypt/argon2 (native builds on serverless) |
| Vitest + RTL + MSW + PGlite | Sync/format logic unit-tested, API tested against real Postgres, HTTP mocked at the boundary | Jest (slower with Vite), mocking the DB (then SQL is untested) |

## 5. Hard problem 1 — the job queue

**The problem.** Alerts must be evaluated on a schedule, against a third-party API that fails, rate
limits and returns garbage sometimes. Doing that inside the request that serves a page is wrong: the
user waits, and a failure is invisible.

**The design.** A `job_runs` table is the queue: `status` (queued / running / succeeded / failed /
dead), `attempts`, `max_attempts`, `scheduled_for`, `last_error`, `payload` JSON. `enqueueJob` inserts
a queued row. `runQueuedJobs` claims up to five due rows (`status = 'queued' AND scheduled_for <= now()
AND attempts < max_attempts`), marks each running, runs it, and writes the outcome. A failure sets
`status = 'failed'`, `last_error`, and `scheduled_for = now() + backoff`, where
`backoffSeconds(n) = 30 * 4^(n-1)` — 30 s, 2 min, 8 min, 32 min. When attempts reach `max_attempts` the
row is marked `dead` and never claimed again.

**The bug worth telling in an interview.** The first version had a "helpful" extra statement: after
marking a job dead, it ran a second `UPDATE` that set it back to `queued` with `attempts = 0`. That
silently turned the dead-letter state into an infinite retry loop, and because the statement passed no
parameters for its `$1` placeholder it threw and the `.catch(() => undefined)` swallowed it — so the
queue looked correct in the UI while never actually parking anything. The fix was to delete the
statement, and the regression test inserts a job with `max_attempts = 1`, runs the cron twice, and
asserts the row stays `dead` with the same attempt count.

**Why not a real queue (SQS, BullMQ)?** For one job a day, a table plus a cron is honest and free. The
table also gives the workspace UI its run history for nothing. The trade-off is that the runner is
invoked by the same cron that enqueues, so a backlog drains only as fast as the cron fires; with real
traffic the runner would move to a queue with visibility timeouts.

**Idempotency.** Ingest writes `rate_snapshots` with `ON CONFLICT (rate_date, base) DO UPDATE`, so
running the job twice for the same day updates rather than duplicates. Alert events are suppressed
for 24 hours per rule, so a job that runs twice does not double-notify.

## 6. Hard problem 2 — one response, three views

The chart, the table and the summary stats all describe the same timeseries. The naive version makes
three requests (latest, timeseries, currencies) in three components and lets them disagree while
loading.

What the code does:

1. `filtersSlice` holds base, symbols, range, chart mode and search. `UrlSync` mirrors it into the
   query string and reads it back on load, so a view is shareable and reload-safe.
2. One `useGetTimeseriesQuery` call per (base, symbols, range) feeds the chart, the table rows and the
   stats. `lib/series.ts` has the pure transforms — `toPoints`, `indexedRows`, `percentRows`,
   `changeOver`, `valuesFor` — and they are unit-tested without React.
3. RTK Query de-duplicates the request across components and keeps the data for ten minutes
   (`keepUnusedDataFor: 600`), so switching tabs does not refetch.

**The trade-off.** A single big response is fine for five currencies over three years; for fifty
currencies the payload would need pagination or per-currency requests.

## 7. Data model decisions

- `rate_snapshots` is keyed `(rate_date, base)` and stores the whole rate map as JSONB: one row per day,
  no join table, and the ingest is idempotent by construction.
- `alert_rules` stores `direction` and `threshold`; `alert_events` stores the observed rate and the
  time, so the history explains itself later even if the threshold is edited.
- `job_runs.workspace_id` is nullable: the ingest job is global, but a job created by a workspace (a
  retry) is scoped to it so one team's failures are not visible to another.
- Every table that a workspace owns carries `workspace_id` and every query filters on it.

## 8. Testing strategy

| Layer | Tool | What it proves |
| --- | --- | --- |
| Series transforms | Vitest | Indexing, percent change, range slicing — the maths behind the chart |
| URL state | Vitest | Filters round-trip through the query string, including defaults and bad input |
| API | Vitest + PGlite | Auth, workspace isolation, watchlists, conversions, alerts, the job lifecycle (fail → retry → succeed), dead-letter parking, cron secret |
| HTTP | MSW | The client's account calls and error handling |
| Components | RTL | Converter validation, rates table rendering, overview page states |
| Accessibility | Playwright + axe-core | Zero WCAG 2.1 A/AA violations on the dashboard, the converter (including its error state), login, the signed-in workspace and the dark theme |
| End to end | Playwright | Live rates from the real API, a real conversion, the signed-out redirect and the signed-in workspace |

## 9. Interview questions, with answers

**Why RTK Query and not React Query?** Both are good. RTK Query shares the store with the filters, so
one `Provider` and one devtools timeline cover everything, and tag invalidation is enough for this
app's read patterns. React Query would be the pick in a codebase that does not already use Redux.

**How do you stop the chart from lying while data loads?** Every view renders from the same query
result and shows a skeleton while `isLoading`, an error state with a retry on `isError`, and never
mixes two ranges. The URL is the source of truth for what was asked, so a reload reproduces exactly
the same request.

**What happens if Frankfurter is down for a day?** The job fails, backs off, and eventually goes dead;
the UI shows the failed run with its error and a retry button, and the last good snapshot is still
there, so the app keeps serving stale rates rather than nothing.

**How would you scale the ingest to hourly?** Change the cron expression and the `rate_snapshots` key
would need the hour; the queue already handles overlap because a running job is claimed before it
runs, though a real queue with visibility timeouts would be safer.

**Why is the cron protected by a header secret?** `/api/cron/ingest` is a public URL once deployed; the
`x-cron-secret` header (stored in Vercel env) means only the scheduler can trigger it. The test asserts
a request without it gets 401.

**Why not compute alerts in the browser?** The browser is not open at 3 a.m. Alerts are a server
concern; the client only displays rules and events.

**What would you do differently?** I would put the dead-letter behaviour behind its own test from the
first commit, because the bug there was invisible in the UI. And I would type the job payloads per kind
instead of `Record<string, unknown>`.

## 9b. Accessibility: what is checked, and what that proves

`e2e/a11y.spec.ts` runs axe-core against the deployed app with the WCAG 2.0/2.1 A and AA rule sets, on
the dashboard, the converter, the converter after a validation error, login, the signed-in workspace,
and the dashboard again in dark mode. All of them come back with zero violations. The axe build is
injected into the page at test time from a pinned jsDelivr URL instead of being a dependency: it is a
tool that runs inside the browser, and keeping it out of `package.json` keeps the shipped dependency
tree honest.

Two things worth being able to say about that honestly. First, the check is real, not a scan that
silently no-ops: adding an image with no `alt` and a low-contrast block to the live page makes it
report `image-alt` and `color-contrast` immediately, so an empty result means the rules ran and
passed. Second, axe proves the machine-checkable half only. It cannot tell you whether the chart's
description is useful, whether the tab order matches what a person expects, or whether the green
"positive change" colour reads as positive to someone with deuteranopia. Those stay manual, and the
README says so.

## 10. Weaknesses, stated plainly

1. The job runner is invoked by the same cron that enqueues, so throughput is one batch per cron tick.
2. Job payloads are untyped JSON.
3. Alerts are evaluated once a day (the cron), not continuously; "above 1.10" means "above at the daily
   snapshot".
4. `rate_snapshots` keeps every day forever with no retention policy.
5. No email or push delivery for an alert event yet; the event is recorded and shown in the app.
6. No Arabic locale or RTL layout. Accessibility is checked automatically by axe in CI, but axe only
   proves the machine-checkable half: focus order through the chart, and whether the alt text is
   meaningful, still need a person.
7. The chart is SVG through Recharts; at a few thousand points it would need downsampling.

## 11. How to demo it in three minutes

1. Open the overview with a base currency and three symbols. Change the range to 1Y and the chart mode
   to Change %; point out that the URL changed and a reload reproduces the view.
2. Add a currency to the table, then open a currency detail page and show the same series rendered
   alone.
3. Convert 2,500 EUR to USD, save the conversion, and show it in the workspace list.
4. Create an alert rule below the current rate so it is already crossed, trigger the ingest from the
   jobs panel (or explain the cron), and watch the run appear in the job history with its status and
   attempts.
5. Explain the dead-letter state: a job that fails five times stops retrying and waits for a person.

## 12. Coming from Angular — the concept map

| Angular | Here |
| --- | --- |
| `HttpClient` service | RTK Query endpoint (`useGetLatestQuery`) |
| `BehaviorSubject` in a service | Redux slice + `useSelector` |
| Route params + query params | React Router params + `UrlSync` reading `useSearchParams` |
| Reactive forms | react-hook-form + Zod |
| `CanActivate` guard | `RequireAuth` wrapper (the server still enforces) |
| Pipes (`currency`, `date`) | `lib/format.ts` helpers |
| `ngOnDestroy` unsubscribe | RTK Query and React effects with cleanup functions |
