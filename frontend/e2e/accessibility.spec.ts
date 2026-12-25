import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import { callApi, signUpWithAccount, today } from './account.ts'

const PAGES = [
  '/',
  '/subscriptions',
  '/reports',
  '/transactions',
  '/budgets',
  '/goals',
  '/products',
  '/households',
  '/recurring',
  '/accounts',
  '/categories',
  '/settings',
]

// axe wants the initials on the user menu's button in its name; "User menu" says more.
const IGNORED_RULES = ['label-content-name-mismatch']

async function findProblems(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).disableRules(IGNORED_RULES).analyze()
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join('\n')}`)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    // Animations would be measured half-way, with faded colours.
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })

    test('the sign-in page has no accessibility problems', async ({ page }) => {
      await page.goto('/login')
      await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()

      expect(await findProblems(page)).toEqual([])
    })

    test('no page has accessibility problems', async ({ page }) => {
      const { accountId, categories } = await signUpWithAccount(page)
      await callApi(page, 'POST', '/transactions', {
        type: 'expense',
        account_id: accountId,
        category_id: categories.Food,
        amount_minor: 1250,
        occurred_on: today(),
        payee: 'Corner Bakery',
      })
      await callApi(page, 'POST', '/savings-goals', {
        name: 'Holiday',
        target_amount_minor: 90_000,
      })

      for (const path of PAGES) {
        await test.step(path, async () => {
          await page.goto(path)
          await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
          await page.waitForLoadState('networkidle')

          expect.soft(await findProblems(page), path).toEqual([])
        })
      }
    })
  })
}
