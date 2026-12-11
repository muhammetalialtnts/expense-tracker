import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Category } from '@/features/categories/api'
import type { Transaction } from '@/features/transactions/api'
import { todayInTimeZone } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { errorResult, healthy, mockApi, type MockResult, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import type { Budget, Summary, UpcomingOccurrence } from '../api'
import { formatPercent, formatPercentChange, NO_CHANGE_TEXT } from '../dashboard-display'
import { periodRange, trendRange } from '../dashboard-period'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const eur = (amountMinor: number) => formatMoney(amountMinor, 'EUR')
const page = <T,>(data: T[]) => ({ data, meta: { page: 1, page_size: 100, total: data.length } })

const food: Category = {
  id: id(10),
  name: 'Food',
  kind: 'expense',
  color: '#f97316',
  icon: 'utensils',
  parent_id: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}
const rent: Category = { ...food, id: id(11), name: 'Rent', color: '#3b82f6' }

const range = { date_from: '2026-03-01', date_to: '2026-03-31', currency: 'EUR' }

const summary: Summary = {
  ...range,
  income_minor: 300_000,
  expense_minor: 120_050,
  net_minor: 179_950,
  previous: {
    date_from: '2026-01-29',
    date_to: '2026-02-28',
    income_minor: 0,
    expense_minor: 100_000,
    net_minor: -100_000,
  },
  change: {
    income_minor: 300_000,
    expense_minor: 20_050,
    net_minor: 279_950,
    income_percent: null,
    expense_percent: 20,
    net_percent: 280,
  },
}

const byCategory = {
  ...range,
  kind: 'expense',
  total_minor: 120_050,
  categories: [
    { category_id: rent.id, name: 'Rent', color: rent.color, icon: 'house', total_minor: 90_000 },
    {
      category_id: food.id,
      name: 'Food',
      color: food.color,
      icon: 'utensils',
      total_minor: 30_050,
    },
  ],
}

const timeseries = {
  ...range,
  interval: 'month',
  points: [
    { period_start: '2026-02-01', income_minor: 0, expense_minor: 100_000, net_minor: -100_000 },
    { period_start: '2026-03-01', income_minor: 300_000, expense_minor: 120_050, net_minor: 1 },
  ],
}

const balanceHistory = {
  ...range,
  account_id: null,
  points: [
    { day: '2026-03-01', balance_minor: 50_000 },
    { day: '2026-03-02', balance_minor: 42_000 },
  ],
}

function makeOccurrence(overrides: Partial<UpcomingOccurrence>): UpcomingOccurrence {
  return {
    recurring_payment_id: id(20),
    name: 'Netflix',
    type: 'expense',
    account_id: id(1),
    category_id: food.id,
    amount_minor: 1_299,
    currency: 'EUR',
    payee: null,
    auto_post: false,
    due_date: '2026-03-03',
    is_overdue: false,
    ...overrides,
  }
}

const upcoming = {
  start_date: '2026-03-02',
  end_date: '2026-03-08',
  occurrences: [
    makeOccurrence({
      recurring_payment_id: id(21),
      name: 'Gym',
      due_date: '2026-02-27',
      is_overdue: true,
    }),
    makeOccurrence({}),
  ],
  totals: [{ currency: 'EUR', expense_minor: 2_598, income_minor: 0 }],
}

function makeBudget(n: number, overrides: Partial<Budget>): Budget {
  return {
    id: id(30 + n),
    category_id: food.id,
    month: '2026-03',
    amount_minor: 10_000,
    currency: 'EUR',
    rollover: false,
    carried_over_minor: 0,
    spent_minor: 5_000,
    remaining_minor: 5_000,
    percent_used: 50,
    created_at: '2026-03-01T00:00:00Z',
    updated_at: '2026-03-01T00:00:00Z',
    ...overrides,
  }
}

const budgets = page([
  makeBudget(1, {
    category_id: food.id,
    spent_minor: 8_500,
    remaining_minor: 1_500,
    percent_used: 85,
  }),
  makeBudget(2, {
    category_id: rent.id,
    spent_minor: 12_000,
    remaining_minor: -2_000,
    percent_used: 120,
  }),
])

const bakery: Transaction = {
  id: id(40),
  type: 'expense',
  account_id: id(1),
  to_account_id: null,
  category_id: food.id,
  amount_minor: 1_250,
  currency: 'EUR',
  occurred_on: '2026-03-02',
  payee: 'Bakery',
  note: null,
  recurring_payment_id: null,
  occurrence_date: null,
  created_at: '2026-03-02T10:00:00Z',
  updated_at: '2026-03-02T10:00:00Z',
}

type Routes = Record<string, MockResult>

const fullRoutes: Routes = {
  '/api/v1/stats/summary': okResult(summary),
  '/api/v1/stats/by-category': okResult(byCategory),
  '/api/v1/stats/timeseries': okResult(timeseries),
  '/api/v1/stats/balance-history': okResult(balanceHistory),
  '/api/v1/recurring/upcoming': okResult(upcoming),
  '/api/v1/budgets': okResult(budgets),
  '/api/v1/transactions': okResult(page([bakery])),
  '/api/v1/categories': okResult(page([food, rent])),
}

function mockDashboard(overrides: Routes = {}) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      ...fullRoutes,
      ...overrides,
    },
  })
}

function card(name: string) {
  const heading = screen.getByRole('heading', { level: 2, name })
  const element = heading.closest('[data-slot="card"]')
  if (!(element instanceof HTMLElement)) throw new Error(`No card for ${name}`)
  return element
}

function withQuery(query: Record<string, unknown>) {
  return { params: { query: expect.objectContaining(query) as unknown } }
}

describe('DashboardPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows every card with the data from the API', async () => {
    mockDashboard()
    renderApp('/')

    const income = await screen.findByRole('group', { name: 'Income' })
    expect(within(income).getByText(eur(300_000))).toBeInTheDocument()
    expect(within(income).getByText(NO_CHANGE_TEXT)).toHaveAttribute('data-tone', 'neutral')

    // More spending is bad news; more net is good news.
    const expenses = screen.getByRole('group', { name: 'Expenses' })
    expect(within(expenses).getByText(formatPercentChange(20))).toHaveAttribute(
      'data-tone',
      'negative',
    )
    const net = screen.getByRole('group', { name: 'Net' })
    expect(within(net).getByText(formatPercentChange(280))).toHaveAttribute('data-tone', 'positive')

    expect(await screen.findByRole('figure', { name: 'Spending by category' })).toBeInTheDocument()
    expect(within(card('Spending by category')).getAllByText('Rent').length).toBeGreaterThan(0)
    expect(screen.getByRole('figure', { name: 'Income vs expense (6 months)' })).toBeInTheDocument()
    expect(screen.getByRole('figure', { name: 'Balance trend' })).toBeInTheDocument()

    const upcomingCard = card('Upcoming payments')
    expect(await within(upcomingCard).findByText('Gym')).toBeInTheDocument()
    expect(within(upcomingCard).getByText('Overdue')).toBeInTheDocument()
    expect(
      within(upcomingCard).getAllByText(formatMoney(-1_299, 'EUR', { signDisplay: 'always' })),
    ).toHaveLength(2)
    expect(within(upcomingCard).getByRole('link', { name: 'All recurring' })).toHaveAttribute(
      'href',
      '/recurring',
    )

    const budgetsCard = card('Budgets this month')
    const [rentRow, foodRow] = await within(budgetsCard).findAllByRole('listitem')
    // Most-used first: Rent is overspent, Food is past the warning line.
    expect(rentRow).toHaveAttribute('data-status', 'danger')
    expect(rentRow).toHaveTextContent(`Over budget · ${formatPercent(120)}`)
    expect(foodRow).toHaveAttribute('data-status', 'warning')
    expect(
      within(budgetsCard).getByRole('progressbar', { name: 'Rent budget used' }),
    ).toHaveAttribute('aria-valuenow', '100')

    const recentCard = card('Recent transactions')
    expect(await within(recentCard).findByText('Bakery')).toBeInTheDocument()
    expect(
      within(recentCard).getByText(formatMoney(-1_250, 'EUR', { signDisplay: 'always' })),
    ).toBeInTheDocument()
    expect(within(recentCard).getByRole('link', { name: 'All transactions' })).toHaveAttribute(
      'href',
      '/transactions',
    )
  })

  it('asks the API for the period, the six-month trend and the current month', async () => {
    const { getSpy } = mockDashboard()
    renderApp('/?period=last-month')

    await screen.findByRole('group', { name: 'Income' })
    const today = todayInTimeZone(testUser.timezone)
    const lastMonth = periodRange('last-month', today)
    const trend = trendRange(today)

    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/stats/summary',
      withQuery({
        date_from: lastMonth.dateFrom,
        date_to: lastMonth.dateTo,
        currency: testUser.default_currency,
      }),
    )
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/stats/timeseries',
      withQuery({ date_from: trend.dateFrom, date_to: trend.dateTo, interval: 'month' }),
    )
    expect(getSpy).toHaveBeenCalledWith('/api/v1/budgets', withQuery({ month: today.slice(0, 7) }))
    expect(getSpy).toHaveBeenCalledWith('/api/v1/recurring/upcoming', withQuery({ days: 7 }))
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/transactions',
      withQuery({ sort: '-occurred_on', page_size: 5 }),
    )
  })

  it('keeps the chosen period in the URL', async () => {
    const user = userEvent.setup()
    mockDashboard()
    const { router } = renderApp('/')

    const select = await screen.findByRole('combobox', { name: 'Period' })
    expect(select).toHaveTextContent('This month')
    await user.click(select)
    await user.click(await screen.findByRole('option', { name: 'Last 3 months' }))

    expect(router.state.location.search).toBe('?period=last-3-months')
    expect(screen.getByRole('combobox', { name: 'Period' })).toHaveTextContent('Last 3 months')
  })

  it('shows an error in one card without breaking the others', async () => {
    const user = userEvent.setup()
    let summaryResult = errorResult(500, 'INTERNAL_ERROR')
    mockApi({
      get: {
        '/api/v1/auth/me': okResult(testUser),
        '/api/v1/health': healthy(),
        ...fullRoutes,
        '/api/v1/stats/summary': () => summaryResult,
        '/api/v1/budgets': errorResult(500, 'INTERNAL_ERROR'),
      },
    })
    renderApp('/')

    expect(await screen.findByText('Could not load your totals.')).toBeInTheDocument()
    expect(await screen.findByText('Could not load your budgets.')).toBeInTheDocument()
    expect(await screen.findByRole('figure', { name: 'Spending by category' })).toBeInTheDocument()
    expect(await within(card('Recent transactions')).findByText('Bakery')).toBeInTheDocument()
    expect(await within(card('Upcoming payments')).findByText('Gym')).toBeInTheDocument()

    // The failed card retries on its own.
    summaryResult = okResult(summary)
    const totalsError = screen
      .getByText('Could not load your totals.')
      .closest('[data-slot="card"]')
    if (!(totalsError instanceof HTMLElement)) throw new Error('No totals card')
    await user.click(within(totalsError).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('group', { name: 'Income' })).toBeInTheDocument()
    expect(screen.getByText('Could not load your budgets.')).toBeInTheDocument()
  })

  it('shows empty states when there is nothing yet', async () => {
    mockDashboard({
      '/api/v1/stats/by-category': okResult({ ...byCategory, total_minor: 0, categories: [] }),
      '/api/v1/stats/timeseries': okResult({
        ...timeseries,
        points: timeseries.points.map((point) => ({
          ...point,
          income_minor: 0,
          expense_minor: 0,
          net_minor: 0,
        })),
      }),
      '/api/v1/stats/balance-history': okResult({
        ...balanceHistory,
        points: balanceHistory.points.map((point) => ({ ...point, balance_minor: 0 })),
      }),
      '/api/v1/recurring/upcoming': okResult({ ...upcoming, occurrences: [], totals: [] }),
      '/api/v1/budgets': okResult(page([])),
      '/api/v1/transactions': okResult(page([])),
    })
    renderApp('/')

    expect(await screen.findByText('Nothing due')).toBeInTheDocument()
    expect(await screen.findByText('No budgets this month')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Set up budgets' })).toHaveAttribute('href', '/budgets')
    expect(await screen.findByText('No transactions yet')).toBeInTheDocument()
    // The three charts fall back to their own empty state.
    expect(await screen.findAllByText('No data yet')).toHaveLength(3)
  })
})
