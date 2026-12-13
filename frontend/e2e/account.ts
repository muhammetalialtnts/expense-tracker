import { randomUUID } from 'node:crypto'

import { expect, type Page } from '@playwright/test'

import { API_V1_URL, APP_URL } from './settings.ts'

export interface TestAccount {
  accountId: string
  /** Category ids by name. */
  categories: Record<string, string>
}

export function newCredentials() {
  return { email: `e2e-${randomUUID()}@example.com`, password: randomUUID(), name: 'Ada Test' }
}

/** Calls the API as the person signed in on this page. */
export async function callApi(
  page: Page,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  data?: unknown,
): Promise<unknown> {
  const response = await page.request.fetch(`${API_V1_URL}${path}`, {
    method,
    data,
    headers: { Origin: APP_URL },
  })
  expect(response.ok(), `${method} ${path}: ${String(response.status())}`).toBe(true)
  const text = await response.text()
  return text === '' ? null : (JSON.parse(text) as unknown)
}

/** Signs up a new person through the API, with the setup done and one bank account. */
export async function signUpWithAccount(page: Page): Promise<TestAccount> {
  await callApi(page, 'POST', '/auth/register', newCredentials())
  await callApi(page, 'PATCH', '/me', { default_currency: 'EUR', timezone: 'Europe/Istanbul' })
  await callApi(page, 'POST', '/me/setup-complete')
  const account = (await callApi(page, 'POST', '/accounts', {
    name: 'Everyday',
    type: 'bank',
    currency: 'EUR',
    opening_balance_minor: 100_000,
  })) as { id: string }
  const categories = (await callApi(page, 'GET', '/categories?kind=expense&page_size=100')) as {
    data: { id: string; name: string }[]
  }
  return {
    accountId: account.id,
    categories: Object.fromEntries(categories.data.map(({ id, name }) => [name, id])),
  }
}

/** Today in the time zone of the test person, as YYYY-MM-DD. */
export function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date())
}
