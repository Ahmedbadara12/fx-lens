# FX Lens — currency analytics dashboard

A React + TypeScript dashboard over live European Central Bank reference rates. Pick a base
currency, compare up to six others, read the trend, sort the table, and convert an amount.

**Live:** https://fx-lens-ahmedbadara12s-projects.vercel.app
**Repo:** https://github.com/Ahmedbadara12/fx-lens
**Study guide:** [docs/STUDY_GUIDE.md](docs/STUDY_GUIDE.md) — architecture, dependencies justified, the job queue and its dead-letter bug, interview questions and honest weaknesses.

## What it does

- **Dashboard** (`/`) — stat cards, a multi-series chart (indexed to 100 or percent change), a
  sortable rate table with per-row sparklines and 1 day / 1 week / 1 month moves, and a search box.
- **Currency detail** (`/currency/:code`) — one currency against the base, with range high/low,
  mean, standard deviation and a one-month change.
- **Converter** (`/convert`) — amount plus two currencies, validated locally with Zod before any
  request, showing the rate and the date it is from.
- **Shareable state** — base, compared currencies, range, chart mode and search all live in the
  query string, so any URL reproduces the exact view.
- **Themes** — dark and light, following `prefers-color-scheme` until the user picks one.

## Stack and why

| Piece | Why it is here |
| --- | --- |
| React 18 + TypeScript (strict) | Component model for a data-heavy UI; strict types catch shape drift at the API boundary |
| Vite | Fast dev server, first-class TS, small config, chunk control in `vite.config.ts` |
| Redux Toolkit + RTK Query | RTK Query owns every server read (caching, de-duplication, loading/error state); a plain slice owns UI filters |
| React Router 6 | Three real routes plus a 404, with route-level code splitting |
| Recharts | Declarative SVG charts that work with React state; `ResponsiveContainer` handles resize |
| react-hook-form + Zod | Form state without re-rendering on every keystroke, and one schema that is the single source of validation truth |
| Vitest + React Testing Library + MSW | Unit tests for pure logic, component tests through the DOM, MSW intercepts the real HTTP calls |
| ESLint (flat config) + GitHub Actions | Lint, typecheck, test and build on every push |

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 68 tests
npm run lint
npm run typecheck
npm run build      # typecheck + production build into dist/
```

## Structure

```
src/
  app/            store.ts (RTK + RTK Query wiring), api.ts (endpoints), hooks.ts (typed hooks)
  features/
    filters/      filtersSlice.ts (Redux state), urlState.ts (URL <-> state), UrlSync.tsx
    rates/        RatesTable.tsx (sortable, filterable), Sparkline.tsx
    chart/        RateChart.tsx (Recharts wrapper with an accessible summary)
    converter/    Converter.tsx, schema.ts (Zod)
    currencies/   BaseCurrencySelect.tsx, CurrencyChecklist.tsx
  lib/            format.ts, series.ts (series maths), dateRange.ts, constants.ts, types.ts
  pages/          OverviewPage, CurrencyPage, ConverterPage, NotFoundPage
  components/     Layout, ThemeToggle, ErrorBoundary, EmptyState, Stat, Skeleton
  test/           MSW server + fixtures, setup, render helpers
```

## Decisions worth knowing

1. **Reads go through RTK Query, writes go through Redux slices.** There are no `useEffect` fetches.
   The same base/range/symbols combination is served from cache until `keepUnusedDataFor` (10
   minutes) expires, and changing the compared currencies only refetches the series, not the
   currency list.
2. **The URL is a snapshot, Redux is the runtime.** `UrlSync` hydrates the store once from the query
   string, then mirrors every change back with `history.replaceState` — so the back button leaves
   the page instead of walking back through filter states.
3. **One fetch powers three views.** A single time-series call feeds the chart, the table changes and
   the sparklines. `lib/series.ts` turns the API's `date -> { code: rate }` map into ordered points
   and then into indexed or percent rows.
4. **Change columns always fetch at least 35 days** (`MIN_LOOKBACK_DAYS`), even for the 1 month range,
   because a 1 week change needs five trading days *before* the visible window starts.
5. **Charts compare on a common scale.** Raw rates for JPY and GBP on one axis are unreadable, so the
   chart offers indexed (100 at range start) or percent change, both of which are comparable.
6. **Accessibility is not an afterthought.** Skip link, labelled controls, `aria-sort` on sortable
   headers, `role="img"` with a text summary on the chart, `aria-live` on the converter result,
   visible focus rings, and reduced-motion support.
7. **Performance.** Route-level `React.lazy`, manual vendor chunks (React / charts / state), memoised
   series maths, and `React.memo`-free simple components because the heavy work is in the maths.

## Data

Rates come from [Frankfurter](https://frankfurter.dev), which republishes the ECB's daily reference
rates. They are published on working days only, they are not tradeable quotes, and the latest
available day is whatever the ECB last published — the UI shows that date rather than pretending
today's rate exists.

## Tests

68 tests across 10 files:

- `lib/*.test.ts` — formatting, series maths (indexing, percent change, lookback change, stats,
  sparkline path), date range maths.
- `features/filters/*.test.ts` — reducer rules (base currency can't compare against itself, at least
  one and at most six compared currencies) and URL parsing that ignores junk instead of crashing.
- `features/converter/*.test.ts(x)` — Zod schema edge cases and the form's error and success paths.
- `features/rates/RatesTable.test.tsx` — default order, numeric sorting, `aria-sort`, filtering, empty
  state.
- `pages/OverviewPage.test.tsx` — the page renders a row per currency, the latest date, the chart's
  accessible name, and the selected base currency.
- `lib/chunkReload.test.ts` — the deploy-skew guard: one reload on a missing chunk, rethrow inside
  the window, guard cleared on success.

MSW answers the three API endpoints with fixed fixtures, so tests never touch the network and never
depend on today's rates.

## Known limits

- ECB reference rates only: no intraday, no crypto, no historical beyond what Frankfurter serves.
- No server-side rendering; the first paint is a client render.
- The converter converts once per submit rather than live-typing, to keep requests predictable.

## End-to-end tests

`npm run test:e2e` drives the deployed app with Playwright: the dashboard renders a live rates table,
the converter rejects junk input and then converts EUR to USD against the real ECB rate, and
`/workspace` sends a signed-out visitor to the login page before letting the demo owner in. It runs
against `E2E_BASE_URL` (the deployed URL by default), so the API, the session cookie and the real
rate provider are all exercised. CI runs it on pushes to `main`.

The same suite runs axe-core with the WCAG 2.0/2.1 A/AA rules against the dashboard, the converter
(clean and with a validation error), login, the signed-in workspace and the dark theme. All of them
come back with zero violations. axe is injected into the page at test time from a pinned jsDelivr
build rather than added as a dependency, because it is a tool that runs inside the browser, not
something the app ships. axe only covers the machine-checkable half of accessibility; focus order and
whether alt text is meaningful still need a person.

## Performance

Measured on 10 December 2026 against the deployed app, Lighthouse 13.8.0 in its default mobile
emulation, on the public entry page (the dashboard):

| Category | Score |
| --- | --- |
| Performance | 83 |
| Accessibility | 100 |
| Best practices | 96 |
| SEO | 54 |

First contentful paint 0.9 s, largest contentful paint 2.5 s, total blocking time 560 ms, cumulative
layout shift 0. Two runs the same evening gave 82 and 83, both with a layout shift of 0.

An earlier measurement the same day read 66 with a cumulative layout shift of 0.82, and that was a
real defect rather than noise. A short route fallback let the footer sit inside the viewport and then
jump out of it when the page mounted, and the header changed height when the session resolved. The
fallback now reserves roughly a dashboard's height, the header has a reserved height, and the
dashboard no longer renders an extra card that disappears once data arrives. The layout shift went to
0 and performance rose with it; largest contentful paint moved later, to 2.5 s, because the real
content now paints into reserved space instead of an empty one.

Total blocking time is the remaining weak number and it is the free tier: the first request after a
quiet spell wakes the Neon database, so a cold run is slower than a warm one. SEO scores low because
this is a signed-in dashboard with no meta description, which is not worth fixing for what the app is.

Re-run it before quoting any of this:

    npx lighthouse https://fx-lens-ahmedbadara12s-projects.vercel.app/ \\
      --only-categories=performance,accessibility,best-practices,seo --chrome-flags="--headless=new"

The numbers move with cold starts, so treat them as a snapshot, not a promise.

## Deploys and stale tabs

Each deploy replaces the hashed route chunks, so a tab that was open during a deploy can ask for a
file that no longer exists and the route never loads. `src/lib/chunkReload.ts` reloads once on a
failed chunk import and rethrows if the same failure repeats within ten seconds, so a real error
still reaches the boundary instead of reloading forever.

## Deploy

Vercel, connected to the `main` branch of the GitHub repo. `vercel.json` sets the Vite framework
preset and a rewrite to `index.html` so deep links like `/currency/USD` resolve on a hard refresh.

## Demo accounts

The deployed app ships with two seeded accounts so anyone can look around:

| Email | Password | Role |
| --- | --- | --- |
| owner@demo.fxlens.dev | demo-password-2026 | owner |
| member@demo.fxlens.dev | demo-password-2026 | member |

Both live in one demo workspace and nothing else. Sign in as the owner to see the
invite form, the delete buttons and the job retry control; sign in as the member to
see the same data with those controls gone and the API refusing them anyway.

`npm run seed:demo` puts the demo workspace back to a clean state: it resets the
watchlists, saved conversions, alert rules and job history, and removes any other
workspace the demo users created.

## Configuration

Copy `.env.example` to `.env.local` for local work and set:

- `DATABASE_URL` - Postgres connection string
- `CRON_SECRET` - shared secret the scheduled ingest job sends

Secrets live in the hosting environment and in `.env.local`, which is gitignored.
Nothing in this repository contains a credential.
