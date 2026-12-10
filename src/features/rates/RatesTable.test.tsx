import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import RatesTable, { type RateRow } from './RatesTable'
import { renderWithProviders } from '../../test/utils'

const rows: RateRow[] = [
  { code: 'USD', name: 'US Dollar', rate: 1.08, day: 0.2, week: 0.4, month: 1.5, spark: [1, 1.05, 1.08] },
  { code: 'GBP', name: 'British Pound', rate: 0.85, day: -0.1, week: -0.3, month: -0.9, spark: [0.9, 0.88, 0.85] },
  { code: 'JPY', name: 'Japanese Yen', rate: 175.3, day: 0.05, week: 0.1, month: 2.2, spark: [170, 173, 175] },
]

function renderTable(overrides: Partial<React.ComponentProps<typeof RatesTable>> = {}) {
  const onSearchChange = vi.fn()
  const utils = renderWithProviders(
    <RatesTable rows={rows} base="EUR" search="" onSearchChange={onSearchChange} {...overrides} />,
  )
  return { onSearchChange, ...utils }
}

function bodyRows() {
  const table = screen.getByRole('table')
  return within(table).getAllByRole('row').slice(1)
}

describe('RatesTable', () => {
  it('renders one row per currency, sorted by code by default', () => {
    renderTable()
    const codes = bodyRows().map((row) => within(row).getAllByRole('link')[0].textContent)
    expect(codes).toEqual(['GBP', 'JPY', 'USD'])
  })

  it('sorts numerically by rate when the column header is used', async () => {
    const user = userEvent.setup()
    renderTable()

    await user.click(screen.getByRole('button', { name: /Rate/ }))
    const codes = bodyRows().map((row) => within(row).getAllByRole('link')[0].textContent)
    expect(codes).toEqual(['JPY', 'USD', 'GBP'])
  })

  it('exposes the sort direction to assistive tech', async () => {
    const user = userEvent.setup()
    renderTable()
    const header = screen.getByRole('columnheader', { name: /Currency/ })
    expect(header).toHaveAttribute('aria-sort', 'ascending')
    await user.click(within(header).getByRole('button'))
    expect(header).toHaveAttribute('aria-sort', 'descending')
  })

  it('filters by currency name', () => {
    renderTable({ search: 'pound' })
    const codes = bodyRows().map((row) => within(row).getAllByRole('link')[0].textContent)
    expect(codes).toEqual(['GBP'])
  })

  it('shows an empty state when nothing matches', () => {
    renderTable({ search: 'zzz' })
    expect(screen.getByText(/No currency matches/)).toBeInTheDocument()
  })

  it('reports search changes to the caller', async () => {
    const user = userEvent.setup()
    const { onSearchChange } = renderTable()
    await user.type(screen.getByLabelText(/Filter currencies/), 'jpy')
    expect(onSearchChange).toHaveBeenCalled()
  })
})
