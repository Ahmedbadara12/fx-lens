import { Suspense, lazy } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import RouteAnnouncer from './components/RouteAnnouncer'
import ErrorBoundary from './components/ErrorBoundary'
import UrlSync from './features/filters/UrlSync'
import RequireAuth from './features/auth/RequireAuth'
import { SkeletonBlock } from './components/Skeleton'

// Route-level code splitting: the chart library only downloads on the pages
// that draw a chart.
const OverviewPage = lazy(() => import('./pages/OverviewPage'))
const CurrencyPage = lazy(() => import('./pages/CurrencyPage'))
const ConverterPage = lazy(() => import('./pages/ConverterPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const WorkspacePage = lazy(() => import('./pages/WorkspacePage'))

function RouteFallback() {
  return (
    <div className="stack" aria-busy="true">
      <SkeletonBlock height={28} width="38%" />
      <SkeletonBlock height={180} />
      <SkeletonBlock height={220} />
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
