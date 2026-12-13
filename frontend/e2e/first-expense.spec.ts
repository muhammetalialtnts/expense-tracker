import { expect, test } from '@playwright/test'

import { newCredentials } from './account.ts'

test('a new person signs up, adds an account and an expense, and sees it on the dashboard', async ({
  page,
}) => {
  const { name, email, password } = newCredentials()
  await page.goto('/')
  await page.getByRole('link', { name: 'Create an account' }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Welcome to Hesapça!' })).toBeVisible()
  await page.getByRole('button', { name: 'Get started' }).click()
  for (const step of ['Language', 'Default currency', 'Time zone']) {
    await expect(page.getByRole('heading', { name: step, level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Next' }).click()
  }
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()

  await page.getByRole('link', { name: 'Accounts' }).click()
  await page.getByRole('button', { name: 'Add your first account' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('Everyday')
  await page.getByRole('button', { name: 'Add account' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.getByRole('link', { name: 'Transactions' }).click()
  await page.getByRole('button', { name: 'Add your first transaction' }).click()
  const form = page.getByRole('dialog', { name: 'New transaction' })
  await form.getByLabel('Category').click()
  await page.getByRole('option', { name: 'Food' }).click()
  await form.getByLabel(/^Amount/).fill('12.50')
  await form.getByLabel('Payee (optional)').fill('Corner Bakery')
  await form.getByRole('button', { name: 'Add transaction' }).click()
  await expect(form).toBeHidden()

  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByText('Corner Bakery')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Expenses' })).toContainText('12.50')
})
