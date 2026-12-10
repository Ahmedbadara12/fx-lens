import { expect, test, type Page } from '@playwright/test'

/**
 * axe-core against the deployed app, on every state a person can reach.
 *
 * The axe build is injected from jsDelivr at a pinned version rather than added
 * as a dependency: it is a test-time tool that runs inside the page, and pinning
 * it here keeps the app's dependency tree honest about what it ships.
 */
const AXE_URL = 'https://cdn.jsdelivr.net/npm/axe-core@4.14.1/axe.min.js'
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

interface AxeNode {
  target: string[]
}
interface AxeVilolation {
  id: string
  impact: string | null
  help: string
  nodes: AxeNode[]
}

async function scan(page: Page) {
  await page.addScriptTag({ url: AXE_URL })
  const results = await page.evaluate(async (tags) => {
    const axe = (window as unknown as { axe: { run: (context: Document, options: unknown) => Promise<{ violations: AxeVilolation[] }> } }).axe
    return axe.run(document, { runOnly: { type: 'tag', values: tags } })
  }, TAGS)

  return results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.map((node) => node.target.join(' ')),
  }))
}

const OWNER = { email: 'owner@demo.fxlens.dev', password: 'demo-password-2026' }

test.describe('accessibility', () => {
  test('dashboard has no WCAG A/AA violations', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Currency dashboard' })).toBeVisible()
    expect(await scan(page)).toEqual([])
  })

  test('converter has no WCAG A/AA violations, including its error state', async ({ page }) => {
    await page.goto('/convert')
    await expect(page.getByRole('heading', { name: 'Currency converter' })).toBeVisible()
    expect(await scan(page)).toEqual([])

    await page.getByLabel('Amount').fill('abc')
    await page.getByRole('button', { name: 'Convert' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    expect(await scan(page)).toEqual([])
  })

  test('login has no WCAG A/AA violations', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    expect(await scan(page)).toEqual([])
  })

  test('the dark theme has no WCAG A/AA violations either', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /theme/i }).click()
    expect(await scan(page)).toEqual([])
  })

  test('the signed-in workspace has no WCAG A/AA violations', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Email').fill(OWNER.email)
    await page.getByLabel('Password').fill(OWNER.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    // Wait for the session to land before navigating again: a reload started
    // while the login request is in flight cancels it and bounces to /login.
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
    await page.goto('/workspace')
    await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible()
    expect(await scan(page)).toEqual([])
  })
})
