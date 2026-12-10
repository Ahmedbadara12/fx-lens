import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/convert': 'Converter',
  '/workspace': 'Workspace',
  '/login': 'Sign in',
  '/register': 'Create an account',
}

/**
 * A single-page app does not move focus on navigation, so a keyboard or screen
 * reader user can be left at the bottom of the previous page. Set the title and
 * move focus to the main landmark on every route change.
 */
export default function RouteAnnouncer() {
  const { pathname } = useLocation()

  useEffect(() => {
    const name = TITLES[pathname] ?? (pathname.startsWith('/currency/') ? 'Currency' : 'Not found')
    document.title = `${name} · FX Lens`
    const main = document.getElementById('main')
    if (main) {
      main.setAttribute('tabindex', '-1')
      main.focus({ preventScroll: true })
    }
  }, [pathname])

  return null
}
