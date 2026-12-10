import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import OverviewPage from './OverviewPage'
import { renderWithProviders } from '../test/utils'

describe('OverviewPage', () => {
  it('loads rates and renders a row per compared currency', async () => {
    renderWithProviders(<OverviewPage />, { filters: { base: 'EUR', symbols: ['USD', 'GBP'] } })

    await waitFor(() => expect(screen.getByRole('table')).toBeInTheDocument())

    const table = screen.getByRole('table')
    expect(within(table).getByRole('link', { name: 'USD' })).toBeInTheDocument()
    expect(within(table).getByRole('link', { name: 'GBP' })).toBeInTheDocument()
  })

  it('shows the latest reference date once the series arrives', async () => {
    renderWithProviders(<OverviewPage />, { filters: { base: 'EUR', symbols: ['USD'] } })
    await waitFor(() => expect(screen.getAllByText(/2026/).length).toBeGreaterThan(0))
    expect(screen.getByText('Latest reference date')).toBeInTheDocument()
  })

  it('renders the chart with an accessible summary', async () => {
    renderWithProviders(<OverviewPage />, { filters: { base: 'EUR', symbols: ['USD', 'GBP'] } })
    const chart = await screen.findByRole('img', { name: /Line chart of USD, GBP against EUR/ })
    expect(chart).toBeInTheDocument()
  })

  it('shows the base currency in the filter panel', async () => {
    renderWithProviders(<OverviewPage />, { filters: { base: 'GBP', symbols: ['USD'] } })
    expect(await screen.findByLabelText('Base currency')).toHaveValue('GBP')
  })
})
