import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Account } from '@/features/accounts/api'
import { formatShare } from '@/components/charts/chart-format'
import { trendRange } from '@/features/dashboard/dashboard-period'
import { todayInTimeZone } from '@/lib/dates'
import { env } from '@/lib/env'
import { formatMoney } from '@/lib/money'
import { errorResult, healthy, mockApi, type MockResult, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import { MESSAGES } from '@/i18n/messages'
import { defaultReportFilters, exportCsvUrl } from '../report-filters'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const page = <T,>(data: T[]) => ({ data, meta: { page: 1, page_size: 100, total: data.length } })

const account = (n: number, currency: string): Account => ({
  id: id(n),
  name: `Account ${String(n)}`,
  type: 'bank',
  currency,
  opening_balance_minor: 0,
  current_balance_minor: 0,
  is_archived: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
})

function breakdown(kind: string, categories: { name: string; total: number }[]) {
  const total = categories.reduce((sum, category) => sum + category.total, 0)
  return {
    date_from: '2026-03-01',
    date_to: '2026-03-31',
    currency: 'EUR',
    kind,
    total_minor: total,
    categories: categories.map((category, index) => ({
      category_id: id(10 + index),
      name: category.name,
      color: '#3b82f6',
      icon: 'tag',
      total_minor: category.total,
    })),
  }
}

const expenses = breakdown('expense', [
  { name: 'Rent', total: 90_000 },
  { name: 'Food', total: 30_000 },
])

const timeseries = {
  date_from: '2026-03-01',
  date_to: '2026-03-31',
  currency: 'EUR',
  interval: 'month',
  points: [
    { period_start: '2026-02-01', income_minor: 0, expense_minor: 100_000, net_minor: -100_000 },
    { period_start: '2026-03-01', income_minor: 300_000, expense_minor: 120_050, net_minor: 1 },
  ],
}

const balanceHistory = {
  date_from: '2026-03-01',
  date_to: '2026-03-31',
  currency: 'EUR',
  account_id: null,
  points: [
    { day: '2026-03-01', balance_minor: 50_000 },
    { day: '2026-03-02', balance_minor: 42_000 },
  ],
}

function mockReports(byCategory: MockResult = okResult(expenses)) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/accounts': okResult(page([account(1, 'EUR'), account(2, 'USD')])),
      '/api/v1/stats/by-category': byCategory,
      '/api/v1/stats/timeseries': okResult(timeseries),
      '/api/v1/stats/balance-history': okResult(balanceHistory),
    },
  })
}

function withQuery(query: Record<string, unknown>) {
  return { params: { query: expect.objectContaining(query) as unknown } }
}

const TABLE_LABEL = MESSAGES.en.reports.tableLabel

describe('ReportsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows this month’s spending by category as a chart and a table', async () => {
    const { getSpy } = mockReports()
    renderApp('/reports')

    expect(await screen.findByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: TABLE_LABEL })
    const rent = within(table).getByRole('row', { name: /^Rent/ })
    expect(within(rent).getByText(formatMoney(90_000, 'EUR'))).toBeInTheDocument()
    expect(within(rent).getByText(formatShare(90_000, 120_000))).toBeInTheDocument()
    const total = within(table).getByRole('row', { name: /^Total/ })
    expect(within(total).getByText(formatMoney(120_000, 'EUR'))).toBeInTheDocument()
    expect(screen.getByRole('figure', { name: 'Expenses by category' })).toBeInTheDocument()

    const defaults = defaultReportFilters(todayInTimeZone(testUser.timezone), 'EUR')
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/stats/by-category',
      withQuery({
        date_from: defaults.dateFrom,
        date_to: defaults.dateTo,
        currency: 'EUR',
        kind: 'expense',
      }),
    )
  })

  it('reads the filters from the URL and links the CSV to the same range', async () => {
    const { getSpy } = mockReports(okResult(breakdown('income', [{ name: 'Salary', total: 5 }])))
    renderApp('/reports?from=2026-01-01&to=2026-01-31&kind=income&currency=USD')

    expect(await screen.findByRole('figure', { name: 'Income by category' })).toBeInTheDocument()
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/stats/by-category',
      withQuery({
        date_from: '2026-01-01',
        date_to: '2026-01-31',
        currency: 'USD',
        kind: 'income',
      }),
    )
    expect(screen.getByRole('link', { name: 'Download CSV' })).toHaveAttribute(
      'href',
      exportCsvUrl(env.apiUrl, { dateFrom: '2026-01-01', dateTo: '2026-01-31' }),
    )
  })

  it('shows the six-month trend and the balance for the report’s range and currency', async () => {
    const { getSpy } = mockReports()
    renderApp('/reports?from=2026-01-01&to=2026-01-31&currency=USD')

    expect(
      await screen.findByRole('figure', { name: 'Income vs expense (6 months)' }),
    ).toBeInTheDocument()
    expect(await screen.findByRole('figure', { name: 'Balance trend' })).toBeInTheDocument()

    const trend = trendRange(todayInTimeZone(testUser.timezone))
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/stats/timeseries',
      withQuery({
        date_from: trend.dateFrom,
        date_to: trend.dateTo,
        currency: 'USD',
        interval: 'month',
      }),
    )
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/stats/balance-history',
      withQuery({ date_from: '2026-01-01', date_to: '2026-01-31', currency: 'USD' }),
    )
  })

  it('switches to income and keeps the choice in the URL', async () => {
    const user = userEvent.setup()
    mockReports()
    const { router } = renderApp('/reports')

    await user.click(await screen.findByRole('combobox', { name: 'Show' }))
    await user.click(await screen.findByRole('option', { name: 'Income' }))

    expect(router.state.location.search).toBe('?kind=income')
  })

  it('offers every account currency, the user’s own first', async () => {
    const user = userEvent.setup()
    mockReports()
    renderApp('/reports')

    await user.click(await screen.findByRole('combobox', { name: 'Currency' }))

    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['EUR', 'USD'])
  })

  it('shows the empty state when nothing was spent', async () => {
    mockReports(okResult(breakdown('expense', [])))
    renderApp('/reports')

    expect(await screen.findByRole('figure', { name: 'Expenses by category' })).toBeInTheDocument()
    expect(screen.getByText('No expenses in this period.')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: TABLE_LABEL })).not.toBeInTheDocument()
  })

  it('shows an error with a retry when the report fails to load', async () => {
    mockReports(errorResult(500, 'INTERNAL_ERROR', 'Boom'))
    renderApp('/reports')

    expect(await screen.findByText('Could not load the report.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
