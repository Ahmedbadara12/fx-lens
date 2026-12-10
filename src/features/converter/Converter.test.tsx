import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Converter from './Converter'
import { currenciesFixture } from '../../test/fixtures'
import { renderWithProviders } from '../../test/utils'

async function readyConverter() {
  const user = userEvent.setup()
  const utils = renderWithProviders(<Converter currencies={currenciesFixture} />)
  // Wait for the live rate to arrive before submitting, otherwise the form has
  // nothing to convert with and the assertion would race the request.
  await screen.findByText(/Rate as of/i)
  return { user, ...utils }
}

describe('Converter', () => {
  it('shows a validation error instead of calling the API for bad input', async () => {
    const { user } = await readyConverter()
    const amount = screen.getByLabelText('Amount')

    await user.clear(amount)
    await user.type(amount, 'abc')
    await user.click(screen.getByRole('button', { name: 'Convert' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Amount must be a number')
    expect(screen.queryByText(/USD$/)).not.toBeInTheDocument()
  })

  it('rejects an empty amount', async () => {
    const { user } = await readyConverter()
    await user.clear(screen.getByLabelText('Amount'))
    await user.click(screen.getByRole('button', { name: 'Convert' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter an amount')
  })

  it('converts using the fetched rate', async () => {
    const { user } = await readyConverter()
    const amount = screen.getByLabelText('Amount')

    await user.clear(amount)
    await user.type(amount, '100')
    await user.click(screen.getByRole('button', { name: 'Convert' }))

    await waitFor(() => expect(screen.getByText('108.80 USD')).toBeInTheDocument())
    expect(screen.getByText(/1 EUR = 1.088 USD/)).toBeInTheDocument()
  })

  it('marks both currency selects as labelled controls', async () => {
    await readyConverter()
    expect(screen.getByLabelText('From')).toBeInTheDocument()
    expect(screen.getByLabelText('To')).toBeInTheDocument()
  })
})
