import { expect, test } from '@playwright/test'

import { callApi, signUpWithAccount, today } from './account.ts'

test('a payment that is due today is added by the background job', async ({ page }) => {
  const { accountId, categories } = await signUpWithAccount(page)
  await callApi(page, 'POST', '/recurring', {
    name: 'Flat',
    type: 'expense',
    account_id: accountId,
    category_id: categories.Rent,
    amount_minor: 70_000,
    payee: 'Landlord',
    frequency: 'monthly',
    start_date: today(),
    auto_post: true,
  })

  // The job runs every few seconds here.
  await expect(async () => {
    await page.goto('/transactions')
    await expect(page.getByRole('row', { name: /Landlord/ })).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 45_000 })

  await page.getByRole('button', { name: /^Notifications, \d+ unread/ }).click()
  await expect(page.getByText('Payment added: Flat')).toBeVisible()
})
