import { Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import RouteAnnouncer from './components/RouteAnnouncer'
import ErrorBoundary from './components/ErrorBoundary'
import UrlSync from './features/filters/UrlSync'
import RequireAuth from './features/auth/RequireAuth'
import { SkeletonBlock } from './components/Skeleton'
import { lazyWithRetry } from './lib/chunkReload'

// Route-level code splitting: the chart library only downloads on the pages
// that draw a chart.
const OverviewPage = lazyWithRetry(() => import('./pages/OverviewPage'))
const CurrencyPage = lazyWithRetry(() => import('./pages/CurrencyPage'))
const ConverterPage = lazyWithRetry(() => import('./pages/ConverterPage'))
const NotFoundPage = lazyWithRetry(() => import('./pages/NotFoundPage'))
const LoginPage = lazyWithRetry(() => import('./pages/LoginPage'))
const RegisterPage = lazyWithRetry(() => import('./pages/RegisterPage'))
const WorkspacePage = lazyWithRetry(() => import('./pages/WorkspacePage'))

/**
 * The fallback is shaped like the page it replaces, and reserves its height.
 *
 * A short fallback lets the footer sit inside the viewport and then jump out of
 * it when the real page mounts, which is a large layout shift for no reason.
 * Holding roughly a dashboard's worth of space keeps everything below the fold
 * in both states, so nothing visible moves.
 */
function RouteFallback() {
  return (
    <div className="stack route-fallback" aria-busy="true">
      <SkeletonBlock height={28} width="38%" />
      <SkeletonBlock height={64} />
      <SkeletonBlock height={120} />
      <SkeletonBlock height={340} />
      <SkeletonBlock height={280} />
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <UrlSync />
        <RouteAnnouncer />
      <Layout>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/currency/:code" element={<CurrencyPage />} />
              <Route path="/convert" element={<ConverterPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route
                path="/workspace"
                element={
                  <RequireAuth>
                    <WorkspacePage />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </Layout>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
