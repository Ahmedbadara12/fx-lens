import { expect, test } from '@playwright/test'

const OWNER = { email: 'owner@demo.fxlens.dev', password: 'demo-password-2026' }

test.describe('FX Lens', () => {
  test('the dashboard renders live rates for the base currency', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Currency dashboard' })).toBeVisible()

    const table = page.getByRole('table')
    await expect(table).toBeVisible()
    // The table is fed by the API, not by fixtures: if the network or the
    // server is broken this row never appears.
    await expect(table.getByRole('row').nth(1)).toBeVisible()
    await expect(table.getByText(/EUR|GBP|JPY/).first()).toBeVisible()
  })

  test('the converter validates, then converts with a real rate', async ({ page }) => {
    await page.goto('/convert')
    await expect(page.getByRole('heading', { name: 'Currency converter' })).toBeVisible()

    await page.getByLabel('Amount').fill('abc')
    await page.getByRole('button', { name: 'Convert' }).click()
    await expect(page.getByRole('alert')).toBeVisible()

    await page.getByLabel('Amount').fill('100')
    await page.getByLabel('From', { exact: true }).selectOption('EUR')
    await page.getByLabel('To', { exact: true }).selectOption('USD')
    await page.getByRole('button', { name: 'Convert' }).click()

    const result = page.locator('.card', { has: page.getByRole('heading', { name: 'Result' }) })
    await expect(result.getByText(/at 1 EUR =/)).toBeVisible()
  })

  test('a signed-out visitor cannot open the workspace, and the owner can', async ({ page }) => {
    await page.goto('/workspace')
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()

    await page.getByLabel('Email').fill(OWNER.email)
    await page.getByLabel('Password').fill(OWNER.password)
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page.getByRole('heading', { name: 'Demo workspace' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Watchlists' })).toBeVisible()
  })
})
