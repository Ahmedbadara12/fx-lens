import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import RouteAnnouncer from './RouteAnnouncer'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <RouteAnnouncer />
      <main id="main">content</main>
    </MemoryRouter>,
  )
}

describe('RouteAnnouncer', () => {
  it('sets the document title per route', async () => {
    renderAt('/convert')
    await waitFor(() => expect(document.title).toBe('Converter · FX Lens'))
  })

  it('moves focus to the main landmark on navigation', async () => {
    renderAt('/')
    const main = screen.getByRole('main')
    await waitFor(() => expect(document.activeElement).toBe(main))
  })

  it('titles a currency detail page', async () => {
    renderAt('/currency/USD')
    await waitFor(() => expect(document.title).toBe('Currency · FX Lens'))
  })
})
