import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests run against a real deployment: real ECB data through
 * Frankfurter, the real Postgres-backed API and a real session cookie. Point
 * E2E_BASE_URL at a local `npm run preview` server or at the deployed URL.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'https://fx-lens-ahmedbadara12s-projects.vercel.app',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
