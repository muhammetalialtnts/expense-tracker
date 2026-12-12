import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Category } from '@/features/categories/api'
import {
  errorResult,
  healthy,
  mockApi,
  type MockResult,
  noContentResult,
  okResult,
  testUser,
} from '@/test/api-mock'
import { renderApp } from '@/test/render'
import { formatMoney } from '@/lib/money'

import type { Budget } from '../api'
import { formatMonth } from '../budget-month'

const BUDGETS_URL = '/api/v1/budgets'
const BUDGET_URL = '/api/v1/budgets/{budget_id}'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const eur = (amountMinor: number) => formatMoney(amountMinor, 'EUR')
const monthName = formatMonth

/** 11 December 2026, midday in London (the test user's time zone). */
const NOW = new Date('2026-12-11T12:00:00Z')

function makeCategory(n: number, name: string, overrides: Partial<Category> = {}): Category {
  return {
    id: id(n),
    name,
    kind: 'expense',
    color: '#f97316',
    icon: 'utensils',
    parent_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const food = makeCategory(1, 'Food')
const groceries = makeCategory(2, 'Groceries', { parent_id: food.id })
const rent = makeCategory(3, 'Rent')
const transport = makeCategory(4, 'Transport')
const salary = makeCategory(5, 'Salary', { kind: 'income' })
const categories = [food, groceries, rent, transport, salary]

function makeBudget(n: number, overrides: Partial<Budget>): Budget {
  return {
    id: id(100 + n),
    category_id: food.id,
    month: '2026-12',
    amount_minor: 10_000,
    currency: 'EUR',
    rollover: false,
    repeats: false,
    carried_over_minor: 0,
    spent_minor: 0,
    remaining_minor: 10_000,
    percent_used: 0,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

const foodBudget = makeBudget(1, { spent_minor: 4_000, remaining_minor: 6_000, percent_used: 40 })
const groceriesBudget = makeBudget(2, {
  category_id: groceries.id,
  amount_minor: 20_000,
  rollover: true,
  carried_over_minor: 5_000,
  spent_minor: 21_250,
  remaining_minor: 3_750,
  percent_used: 85,
})
const rentBudget = makeBudget(3, {
  category_id: rent.id,
  spent_minor: 11_200,
  remaining_minor: -1_200,
  percent_used: 112,
})

function page(data: readonly unknown[]) {
  return okResult({ data, meta: { page: 1, page_size: 100, total: data.length } })
}

interface ListInit {
  params: { query: { month: string } }
}

type ApiRoutes = Parameters<typeof mockApi>[0]

function mockBudgets(
  list: (month: string) => MockResult,
  {
    user = testUser,
    routes = {},
  }: { user?: typeof testUser; routes?: Omit<ApiRoutes, 'get'> } = {},
) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(user),
      '/api/v1/health': healthy(),
      '/api/v1/categories': page(categories),
      [BUDGETS_URL]: (init) => list((init as ListInit).params.query.month),
    },
    ...routes,
  })
}

async function openBudgets(path = '/budgets') {
  const user = userEvent.setup()
  const rendered = renderApp(path)
  await screen.findByRole('heading', { level: 1, name: 'Budgets' })
  return { user, ...rendered }
}

const cardFor = (label: string) => screen.getByRole('listitem', { name: label })
const monthHeading = () => within(screen.getByRole('navigation', { name: 'Budget month' }))

/** The months the page asked the API for, in order. */
function requestedMonths(getSpy: ReturnType<typeof mockApi>['getSpy']): string[] {
  // The spy's typed calls are a union of every GET path; only the path and init matter here.
  const calls = getSpy.mock.calls as unknown as [string, unknown][]
  return calls
    .filter(([path]) => path === BUDGETS_URL)
    .map(([, init]) => (init as ListInit).params.query.month)
}

describe('budgets page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('list', () => {
    it('shows each budget with spent, total, remaining and a coloured progress bar', async () => {
      mockBudgets(() => page([foodBudget, groceriesBudget, rentBudget]))
      await openBudgets()

      const foodCard = await screen.findByRole('listitem', { name: 'Food' })
      expect(foodCard).toHaveAttribute('data-status', 'normal')
      expect(foodCard).toHaveTextContent(`${eur(4000)} of ${eur(10000)} spent`)
      expect(foodCard).toHaveTextContent(`${eur(6000)} left`)
      const foodBar = within(foodCard).getByRole('progressbar', { name: 'Food budget used' })
      expect(foodBar).toHaveAttribute('aria-valuenow', '40')
      expect(foodBar).toHaveAttribute('aria-valuetext', `40% used, ${eur(6000)} left`)

      // A subcategory reads "Parent › Child"; carry-over is added to the total.
      const groceriesCard = cardFor('Food › Groceries')
      expect(groceriesCard).toHaveAttribute('data-status', 'warning')
      expect(groceriesCard).toHaveTextContent(`${eur(21250)} of ${eur(25000)} spent`)
      expect(groceriesCard).toHaveTextContent(`Includes ${eur(5000)} carried over`)

      const rentCard = cardFor('Rent')
      expect(rentCard).toHaveAttribute('data-status', 'danger')
      expect(rentCard).toHaveTextContent(`${eur(1200)} over budget`)
      // The bar can't go past full; the text says how far over it is.
      const rentBar = within(rentCard).getByRole('progressbar', { name: 'Rent budget used' })
      expect(rentBar).toHaveAttribute('aria-valuenow', '100')
      expect(rentBar).toHaveAttribute('aria-valuetext', `112% used, ${eur(1200)} over budget`)
    })

    it('sums the month per currency', async () => {
      mockBudgets(() => page([foodBudget, groceriesBudget, rentBudget]))
      await openBudgets()

      const eurTotals = await screen.findByLabelText('EUR totals')
      expect(eurTotals).toHaveTextContent(`Budgeted${eur(45000)}`)
      expect(eurTotals).toHaveTextContent(`Spent${eur(36450)}`)
      expect(eurTotals).toHaveTextContent(`Left${eur(8550)}`)
    })

    it('shows loading, then an empty state for a month without budgets', async () => {
      mockBudgets(() => page([]))
      renderApp('/budgets')

      expect(await screen.findByLabelText('Loading budgets')).toBeInTheDocument()
      expect(await screen.findByText(`No budgets for ${monthName('2026-12')}`)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Add a budget' })).toBeInTheDocument()
    })

    it('shows an error with a retry when the budgets can’t be loaded', async () => {
      let isDown = true
      mockBudgets(() => (isDown ? errorResult(500, 'INTERNAL_ERROR', 'boom') : page([foodBudget])))
      const { user } = await openBudgets()

      expect(await screen.findByText('Could not load your budgets.')).toBeInTheDocument()
      isDown = false
      await user.click(screen.getByRole('button', { name: 'Try again' }))
      expect(await screen.findByRole('listitem', { name: 'Food' })).toBeInTheDocument()
    })
  })

  describe('month', () => {
    it('defaults to this month in the user’s time zone', async () => {
      // Still 30 November in London, but already 1 December in Tokyo.
      vi.setSystemTime(new Date('2026-11-30T20:00:00Z'))
      const { getSpy } = mockBudgets(() => page([]), {
        user: { ...testUser, timezone: 'Asia/Tokyo' },
      })
      await openBudgets()

      expect(
        await monthHeading().findByRole('heading', { name: monthName('2026-12') }),
      ).toBeVisible()
      await waitFor(() => {
        expect(requestedMonths(getSpy)).toEqual(['2026-12'])
      })
    })

    it('reads the month from the URL and switches months there', async () => {
      const { getSpy } = mockBudgets(() => page([]))
      const { user, router } = await openBudgets('/budgets?month=2026-10')

      expect(
        monthHeading().getByRole('heading', { name: monthName('2026-10') }),
      ).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: `Next month, ${monthName('2026-11')}` }))
      expect(router.state.location.search).toBe('?month=2026-11')
      expect(
        monthHeading().getByRole('heading', { name: monthName('2026-11') }),
      ).toBeInTheDocument()

      // The current month keeps a clean URL.
      await user.click(screen.getByRole('button', { name: `Next month, ${monthName('2026-12')}` }))
      expect(router.state.location.search).toBe('')
      expect(screen.getByRole('button', { name: 'This month' })).toBeDisabled()

      await user.click(
        screen.getByRole('button', { name: `Previous month, ${monthName('2026-11')}` }),
      )
      await user.click(
        screen.getByRole('button', { name: `Previous month, ${monthName('2026-10')}` }),
      )
      expect(router.state.location.search).toBe('?month=2026-10')

      await user.click(screen.getByRole('button', { name: 'This month' }))
      expect(router.state.location.search).toBe('')

      await waitFor(() => {
        expect(new Set(requestedMonths(getSpy))).toEqual(new Set(['2026-10', '2026-11', '2026-12']))
      })
    })

    it('ignores an invalid month in the URL', async () => {
      const { getSpy } = mockBudgets(() => page([]))
      await openBudgets('/budgets?month=2026-13')

      expect(
        monthHeading().getByRole('heading', { name: monthName('2026-12') }),
      ).toBeInTheDocument()
      await waitFor(() => {
        expect(requestedMonths(getSpy)).toEqual(['2026-12'])
      })
    })
  })

  describe('changes', () => {
    it('creates a budget for the shown month', async () => {
      const created = makeBudget(9, { category_id: transport.id, month: '2026-11' })
      const { postSpy } = mockBudgets(() => page([foodBudget]), {
        routes: { post: { [BUDGETS_URL]: okResult(created, 201) } },
      })
      const { user } = await openBudgets('/budgets?month=2026-11')
      await screen.findByRole('listitem', { name: 'Food' })

      await user.click(screen.getByRole('button', { name: 'New budget' }))
      const dialog = await screen.findByRole('dialog', {
        name: `New budget for ${monthName('2026-11')}`,
      })
      await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
      // Food already has a budget this month; income categories never can.
      const options = await screen.findAllByRole('option')
      expect(options.map((option) => option.textContent)).toEqual([
        'Food › Groceries',
        'Rent',
        'Transport',
      ])
      await user.click(screen.getByRole('option', { name: 'Transport' }))
      await user.type(within(dialog).getByLabelText('Amount (EUR)'), '150.50')
      await user.click(within(dialog).getByRole('switch', { name: 'Roll over unspent money' }))
      await user.click(within(dialog).getByRole('switch', { name: 'Repeat every month' }))
      await user.click(within(dialog).getByRole('button', { name: 'Add budget' }))

      await waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(BUDGETS_URL, {
          body: {
            category_id: transport.id,
            month: '2026-11',
            amount_minor: 15_050,
            currency: 'EUR',
            rollover: true,
            repeats: true,
          },
        })
      })
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })
      expect(screen.getByText('Budget added.')).toBeInTheDocument()
    })

    it('validates the amount before sending', async () => {
      const { postSpy } = mockBudgets(() => page([]))
      const { user } = await openBudgets()
      await screen.findByText(`No budgets for ${monthName('2026-12')}`)

      await user.click(screen.getByRole('button', { name: 'Add a budget' }))
      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByLabelText('Amount (EUR)'), '1.234')
      await user.click(within(dialog).getByRole('button', { name: 'Add budget' }))

      expect(await within(dialog).findByText('Choose a category.')).toBeInTheDocument()
      expect(
        within(dialog).getByText('Enter an amount above zero with up to 2 decimals, like 250.00.'),
      ).toBeInTheDocument()
      expect(postSpy).not.toHaveBeenCalled()
    })

    it('explains a duplicate budget on the category field', async () => {
      mockBudgets(() => page([]), {
        routes: {
          post: {
            [BUDGETS_URL]: errorResult(409, 'BUDGET_ALREADY_EXISTS', 'Budget already exists'),
          },
        },
      })
      const { user } = await openBudgets()
      await screen.findByText(`No budgets for ${monthName('2026-12')}`)

      await user.click(screen.getByRole('button', { name: 'New budget' }))
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
      await user.click(await screen.findByRole('option', { name: 'Rent' }))
      await user.type(within(dialog).getByLabelText('Amount (EUR)'), '500')
      await user.click(within(dialog).getByRole('button', { name: 'Add budget' }))

      expect(
        await within(dialog).findByText(
          'This category already has a budget this month. Edit that one instead.',
        ),
      ).toBeInTheDocument()
      expect(within(dialog).getByRole('combobox', { name: 'Category' })).toHaveAttribute(
        'aria-invalid',
        'true',
      )
    })

    it('edits only the amount and rollover', async () => {
      const { patchSpy } = mockBudgets(() => page([foodBudget]), {
        routes: { patch: { [BUDGET_URL]: okResult({ ...foodBudget, amount_minor: 12_000 }) } },
      })
      const { user } = await openBudgets()

      const card = await screen.findByRole('listitem', { name: 'Food' })
      await user.click(within(card).getByRole('button', { name: 'Actions for Food budget' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))

      const dialog = await screen.findByRole('dialog', { name: 'Edit Food budget' })
      expect(within(dialog).queryByRole('combobox', { name: 'Category' })).not.toBeInTheDocument()
      expect(within(dialog).queryByRole('combobox', { name: 'Currency' })).not.toBeInTheDocument()
      const amount = within(dialog).getByLabelText('Amount (EUR)')
      expect(amount).toHaveValue('100.00')
      await user.clear(amount)
      await user.type(amount, '120')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith(BUDGET_URL, {
          params: { path: { budget_id: foodBudget.id } },
          body: { amount_minor: 12_000 },
        })
      })
      expect(await screen.findByText('Budget saved.')).toBeInTheDocument()
    })

    it('turns repeating on and off from the menu', async () => {
      let current: Budget = foodBudget
      const { patchSpy } = mockBudgets(() => page([current]), {
        routes: {
          patch: {
            [BUDGET_URL]: () => {
              current = { ...current, repeats: !current.repeats }
              return okResult(current)
            },
          },
        },
      })
      const { user } = await openBudgets()

      const openMenu = async () => {
        const card = await screen.findByRole('listitem', { name: 'Food' })
        await user.click(within(card).getByRole('button', { name: 'Actions for Food budget' }))
        return screen.findByRole('menuitemcheckbox', { name: 'Repeat every month' })
      }
      const item = await openMenu()
      expect(item).not.toBeChecked()
      await user.click(item)

      expect(await screen.findByText('This budget now repeats every month.')).toBeInTheDocument()
      expect(await within(cardFor('Food')).findByText('Repeats every month')).toBeInTheDocument()
      expect(patchSpy).toHaveBeenLastCalledWith(BUDGET_URL, {
        params: { path: { budget_id: foodBudget.id } },
        body: { repeats: true },
      })

      const checked = await openMenu()
      expect(checked).toBeChecked()
      await user.click(checked)

      expect(await screen.findByText('This budget no longer repeats.')).toBeInTheDocument()
      expect(patchSpy).toHaveBeenLastCalledWith(BUDGET_URL, {
        params: { path: { budget_id: foodBudget.id } },
        body: { repeats: false },
      })
    })

    it('says deleting a repeating budget stops it', async () => {
      mockBudgets(() => page([{ ...foodBudget, repeats: true }]))
      const { user } = await openBudgets()

      const card = await screen.findByRole('listitem', { name: 'Food' })
      await user.click(within(card).getByRole('button', { name: 'Actions for Food budget' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))

      expect(await screen.findByRole('alertdialog')).toHaveTextContent('It also stops repeating')
    })

    it('explains when repeating budgets reach a future month', async () => {
      mockBudgets(() => page([]))
      await openBudgets('/budgets?month=2027-01')

      expect(screen.getByText(/Repeating budgets are added when it begins/)).toBeInTheDocument()
    })

    it('deletes a budget after confirmation', async () => {
      const { deleteSpy } = mockBudgets(() => page([foodBudget]), {
        routes: { delete: { [BUDGET_URL]: noContentResult() } },
      })
      const { user } = await openBudgets()

      const card = await screen.findByRole('listitem', { name: 'Food' })
      await user.click(within(card).getByRole('button', { name: 'Actions for Food budget' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))

      const confirm = await screen.findByRole('alertdialog', { name: 'Delete the Food budget?' })
      expect(confirm).toHaveTextContent(
        `The ${eur(10000)} budget for ${monthName('2026-12')} is removed.`,
      )
      await user.click(within(confirm).getByRole('button', { name: 'Delete' }))

      await waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith(BUDGET_URL, {
          params: { path: { budget_id: foodBudget.id } },
        })
      })
      expect(await screen.findByText('Budget deleted.')).toBeInTheDocument()
    })
  })
})
