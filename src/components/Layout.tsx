import { NavLink } from 'react-router-dom'
import type { ReactNode } from 'react'
import ThemeToggle from './ThemeToggle'
import UserMenu from './UserMenu'

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="container site-header__inner">
          <NavLink to="/" className="brand">
            <span className="brand__mark" aria-hidden="true">
              FX
            </span>
            FX Lens
          </NavLink>
          <nav className="main-nav" aria-label="Main">
            <NavLink to="/" end>
              Dashboard
            </NavLink>
            <NavLink to="/convert">Converter</NavLink>
            <NavLink to="/workspace">Workspace</NavLink>
            <ThemeToggle />
            <UserMenu />
          </nav>
        </div>
      </header>
      <main id="main" className="site-main" tabIndex={-1}>
        <div className="container">{children}</div>
      </main>
      <footer className="site-footer">
        <div className="container">
          <p>
            Rates are European Central Bank reference rates published on working days, read live
            from{' '}
            <a href="https://frankfurter.dev" target="_blank" rel="noreferrer">
              Frankfurter
            </a>
            . They are informational and not tradeable quotes.
          </p>
        </div>
      </footer>
    </div>
  )
}
