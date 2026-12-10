# FX Lens — study guide

Read this before an interview about the project. It explains what is there, why, and what an
interviewer will push on. Everything below is true of the code in this repository — if you change the
code, change this file.

## The 60-second pitch

"FX Lens is a currency dashboard over live European Central Bank reference rates. React and
TypeScript with Vite, Redux Toolkit for state, RTK Query for every server read, Recharts for the
charts, and Zod with react-hook-form for the converter. The interesting part is not the UI, it is the
data layer: one time-series request feeds the chart, the table changes and the sparklines, every
filter is in the URL so views are shareable, and the chart has to make currencies of wildly different
magnitudes comparable. It has 49 tests with Vitest and React Testing Library, MSW for the API, and CI
that runs lint, typecheck, tests and build on every push."

## How a page renders, end to end

```
URL query string
   │  UrlSync reads it once on mount
   ▼
Redux filters slice  ── base, symbols[], range, chartMode, search
   │
   ├── useGetCurrenciesQuery()      → GET /v1/currencies      (cached, tag: Currencies)
   └── useGetTimeseriesQuery(...)   → GET /v1/{start}..{end}  (cached per argument set)
                     │
                     ▼
             lib/series.ts: toPoints → indexedRows | percentRows
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
   RateChart (Recharts)     RatesTable rows (rate, 1d, 1w, 1m, sparkline)
```

Every filter change is a new RTK Query argument set, so the cache does the work and there is no
manual loading bookkeeping anywhere in the components.

## Why each dependency is in package.json

- **@reduxjs/toolkit** — `configureStore` sets up sensible middleware, Immer lets reducers be written
  as mutations, and `createSlice` generates the action creators. The filters slice is 80 lines
  instead of 200.
- **@reduxjs/toolkit/query (RTK Query)** — the API layer. `createApi` + `fetchBaseQuery` give caching,
  request de-duplication, `isLoading`/`isFetching`/`isError`, and refetch-on-demand. I did not write a
  single `useEffect` fetch.
- **react-redux** — `useDispatch.withTypes<AppDispatch>()` and `useSelector.withTypes<RootState>()`
  give fully typed hooks without a `useAppSelector(state: RootState)` boilerplate at every call site.
- **react-router-dom** — three routes and a 404, with `NavLink` for the active nav state. Pages are
  `React.lazy` imports so the chart bundle only loads where a chart exists.
- **recharts** — declarative chart primitives that re-render from props. It is heavy (~108 kB gzip),
  which is exactly why it sits in its own chunk.
- **react-hook-form + @hookform/resolvers + zod** — RHF keeps the form uncontrolled (no re-render per
  keystroke) and Zod is the single schema used for validation and for the TypeScript type
  (`z.infer`), so the rules and the types cannot drift.
- **vitest + @testing-library/react + jsdom + msw** — Vitest shares the Vite pipeline so there is no
  separate test config; RTL tests what the user sees; MSW answers HTTP at the network boundary, so
  tests exercise the real RTK Query code path instead of mocking it.
- **eslint + typescript-eslint + eslint-plugin-react-hooks** — flat config, and the hooks rules catch
  the one class of bug React makes easy to write.

## Three problems worth talking about

### 1. Comparing currencies with different magnitudes

The chart's job is "how did these currencies move against EUR". Plotting raw rates fails immediately:
JPY trades around 175 and GBP around 0.85, so a shared linear axis flattens GBP into a straight line
at the bottom.

Fix: never plot raw values. `indexedRows` rebases every series to 100 at the first point, and
`percentRows` shows change since the start. Both are dimension-free, so the comparison is honest.
The tooltip and the axis tick formatter switch with the mode, and the chart's `aria-label` carries the
latest value per currency so a screen reader gets the numbers, not "a chart".

### 2. "1 week change" needs data from before the window you are looking at

The range selector asks the API for exactly the visible window. But the table's "1 week" column
compares the latest rate with five trading days earlier, which is *outside* a one-month window's
start if the window is short, and the "1 month" column needs 21 trading days.

Fix: `startDateFor()` uses `Math.max(RANGE_DAYS[range], MIN_LOOKBACK_DAYS)` — every request fetches
at least 35 days, and `changeOver(points, code, lookback)` walks back from the end of the series, not
from the start. When there is not enough history it returns `null` and the table shows "—" rather
than a misleading 0%.

### 3. Two sources of truth for the filters

Filters live in Redux (the components read them) and in the URL (users share links). Naively syncing
both ways loops: URL → store → URL → store.

Fix: a one-way hydrate and a one-way write-back, in `features/filters/UrlSync.tsx`.
`readFilters()` runs once on mount and dispatches; from then on the store is authoritative and an
effect mirrors the store into the URL with `history.replaceState` (not `pushState`), so pressing Back
leaves the page instead of stepping through every filter change. `readFilters()` also validates:
`?base=US` or `?range=5Y` are ignored rather than fed into the API.

### 4. Testing async UI without flakes

The converter fetches a rate, and the test that submits the form was racing that request. The fix is
not a `sleep`: the component shows a "Rate as of <date>" chip when the query resolves, so the test
waits for that text before interacting (`await screen.findByText(/Rate as of/i)`). A second flake was
`ResizeObserver`, which jsdom does not implement and Recharts' `ResponsiveContainer` needs — stubbed
in `src/test/setup.ts`.

## Questions an interviewer will ask, with honest answers

**Why RTK Query instead of React Query?**
Both solve the same problem. I chose RTK Query because the app already needed Redux for filters, and
having one store means one DevTools timeline and one mental model. With React Query I would have kept
Redux anyway or replaced it with Context, and I preferred the smaller surface. React Query would be
an equally good choice on a greenfield app with no other Redux need.

**Why is filter state in Redux at all, and not in the URL only?**
Because the URL is a serialisation of state, not state: writing to it on every keystroke is slow and
fights the router. Redux is the fast in-memory copy; the URL is the snapshot.

**You have two chart modes. Why not just one?**
Indexed and percent change carry the same information in different units. Indexed reads naturally for
"relative performance", percent reads naturally for "how much did it move". The cost is one extra
branch in the formatter; the benefit is that the chart is legible for both questions.

**How would you add real-time rates?**
The data source is a daily ECB publication, so there is nothing to stream. If the feed became
intraday I would add a WebSocket layer that patches the RTK Query cache with `updateQueryData` and
keep the polling fallback behind the same endpoint definition, so components would not change.

**What happens if the API is down?**
Each page handles `isError` with a retry button and keeps the last successful data visible through
RTK Query's cache. The app never shows a blank screen with a spinner forever.

**Why is the bundle split the way it is?**
Three manual chunks: React + router, the state layer, and Recharts. The chart library is more than
half the JavaScript and only two routes need it, so a manual chunk keeps it out of the initial
download. Route-level `lazy` then decides when that chunk is requested.

**How do you know the accessibility claims are real?**
By construction and by test: the table headers expose `aria-sort`, sort buttons are real `<button>`s,
the chart has `role="img"` with a summary, the converter's errors are `role="alert"` and linked with
`aria-describedby`, and tests query by role and accessible name rather than by class or test id. It
has not been through a manual screen-reader pass, and I would say so.

**What is the weakest part of this project?**
The converter is submit-based rather than live, and there is no persistence of the user's preferred
currencies across sessions. Both were deliberate scope cuts; the first keeps requests predictable,
the second would need a decision about whether preferences belong in the URL, localStorage or an
account.

**What would you do differently with more time?**
Add a small serverless proxy so the browser never depends on a third party's CORS policy, cache
responses at the edge, add Playwright for one end-to-end path, and add a chart data table for
keyboard users instead of relying on the accessible summary.

## Where to look for what

| Concept | File |
| --- | --- |
| Store and middleware | `src/app/store.ts` |
| API endpoints and caching | `src/app/api.ts` |
| Filter rules and limits | `src/features/filters/filtersSlice.ts` |
| URL round-tripping | `src/features/filters/urlState.ts`, `UrlSync.tsx` |
| Series maths | `src/lib/series.ts` |
| Chart | `src/features/chart/RateChart.tsx` |
| Table and sorting | `src/features/rates/RatesTable.tsx` |
| Form validation | `src/features/converter/schema.ts`, `Converter.tsx` |
| Test harness | `src/test/server.ts`, `src/test/utils.tsx`, `src/test/setup.ts` |
| CI | `.github/workflows/ci.yml` |
