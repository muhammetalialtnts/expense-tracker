import { defineConfig, devices } from '@playwright/test'

import { API_PORT, API_URL, APP_PORT, APP_URL, HOST } from './e2e/settings.ts'

const databaseUrl = process.env.E2E_DATABASE_URL
if (!databaseUrl) {
  // Without this, the API would use the database in backend/.env, with your real data in it.
  throw new Error('Set E2E_DATABASE_URL to an empty or throwaway database (see README.md).')
}

const isCi = Boolean(process.env.CI)

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  workers: 2,
  reporter: isCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    // `chrome` uses the installed browser instead of Playwright's own download.
    channel: process.env.E2E_BROWSER_CHANNEL,
    baseURL: APP_URL,
    locale: 'en-US',
    timezoneId: 'Europe/Istanbul',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `uv run --no-sync alembic upgrade head && uv run --no-sync uvicorn app.main:app --host ${HOST} --port ${String(API_PORT)}`,
      cwd: '../backend',
      url: `${API_URL}/api/v1/health`,
      timeout: 120_000,
      env: {
        DATABASE_URL: databaseUrl,
        FRONTEND_ORIGIN: APP_URL,
        RECURRING_JOB_ENABLED: 'true',
        RECURRING_JOB_INTERVAL_SECONDS: '10',
        AUTH_RATE_LIMIT_ATTEMPTS: '1000',
        // Never call services outside this computer, even if backend/.env has keys.
        GEMINI_API_KEY: '',
        EVDS_API_KEY: '',
      },
    },
    {
      command: `pnpm build --outDir dist-e2e && pnpm preview --outDir dist-e2e --host ${HOST} --port ${String(APP_PORT)} --strictPort`,
      url: APP_URL,
      timeout: 120_000,
      env: { VITE_API_URL: API_URL },
    },
  ],
})
