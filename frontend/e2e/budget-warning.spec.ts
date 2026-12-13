import { expect, test } from '@playwright/test'

import { callApi, signUpWithAccount, today } from './account.ts'

test('spending more than the budget shows a warning', async ({ page }) => {
  const { accountId, categories } = await signUpWithAccount(page)
  await callApi(page, 'POST', '/budgets', {
    category_id: categories.Food,
    month: today().slice(0, 7),
    amount_minor: 10_000,
    currency: 'EUR',
  })
  await page.goto('/budgets')
  await expect(page.getByText(/100\.00 left/).first()).toBeVisible()

  await callApi(page, 'POST', '/transactions', {
    type: 'expense',
    account_id: accountId,
    category_id: categories.Food,
    amount_minor: 12_000,
    occurred_on: today(),
    payee: 'Supermarket',
  })
  await page.reload()

  await expect(page.getByText(/20\.00 over budget/).first()).toBeVisible()
  await page.getByRole('button', { name: /^Notifications, \d+ unread/ }).click()
  await expect(page.getByText('Budget exceeded: Food')).toBeVisible()
})
