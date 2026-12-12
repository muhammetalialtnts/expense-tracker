import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Account } from '@/features/accounts/api'
import { errorResult, healthy, mockApi, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import { CURRENCY_VIEW_STORAGE_KEY, setCurrencyView } from './currency-view'

const STAMPS = { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }
const page = (data: readonly unknown[]) =>
  okResult({ data, meta: { page: 1, page_size: 100, total: data.length } })

const account = (id: string, currency: string): Account => ({
  id,
  name: `Account ${id}`,
  type: 'bank',
  currency,
  opening_balance_minor: 0,
  current_balance_minor: 0,
  is_archived: false,
  ...STAMPS,
})
const euroAndDollar = page([account('a', 'EUR'), account('b', 'USD')])

const RATE_DAY = '2026-03-02'
const converted = { rate_date: RATE_DAY, missing_currencies: ['JPY'] }
const noRates = { rate_date: null, missing_currencies: ['USD'] }

const period = { date_from: '2026-03-01', date_to: '2026-03-31', currency: 'EUR' }
const summaryOf = (income: number, expense: number, conversion: unknown) => ({
  ...period,
  conversion,
  income_minor: income,
  expense_minor: expense,
  net_minor: income - expense,
  previous: {
    date_from: '2026-01-29',
    date_to: '2026-02-28',
    income_minor: 0,
    expense_minor: 0,
    net_minor: 0,
  },
  change: {
    income_minor: income,
    expense_minor: expense,
    net_minor: income - expense,
    income_percent: null,
    expense_percent: null,
    net_percent: null,
  },
})
const categoriesOf = (conversion: unknown, total = 90_000) => ({
  ...period,
  conversion,
  kind: 'expense',
  total_minor: total,
  categories: total
    ? [{ category_id: 'rent', name: 'Rent', color: '#3b82f6', icon: 'house', total_minor: total }]
    : [],
})

function mockStats(accounts: ReturnType<typeof page>, conversion: unknown, total = 90_000) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/accounts': accounts,
      '/api/v1/stats/summary': okResult(summaryOf(total * 2, total, conversion)),
      '/api/v1/stats/by-category': okResult(categoriesOf(conversion, total)),
      '/api/v1/stats/timeseries': okResult({
        ...period,
        interval: 'month',
        conversion,
        points: [],
      }),
      '/api/v1/stats/balance-history': okResult({
        ...period,
        conversion,
        account_id: null,
        points: [],
      }),
      '/api/v1/recurring/upcoming': okResult({
        start_date: '2026-03-02',
        end_date: '2026-03-08',
        occurrences: [],
        totals: [],
      }),
      '/api/v1/budgets': page([]),
      '/api/v1/transactions': page([]),
      '/api/v1/categories': page([]),
    },
  })
}

function withQuery(query: Record<string, unknown>) {
  return { params: { query: expect.objectContaining(query) as unknown } }
}

describe('one-currency view', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setCurrencyView('separate')
    window.localStorage.removeItem(CURRENCY_VIEW_STORAGE_KEY)
  })

  describe('dashboard', () => {
    it('shows separate currencies by default, without the approximate sign', async () => {
      const { getSpy } = mockStats(euroAndDollar, null)
      renderApp('/')

      const income = await screen.findByRole('group', { name: 'Income' })
      expect(income).not.toHaveTextContent('≈')
      expect(screen.queryByRole('note')).not.toBeInTheDocument()
      expect(getSpy).toHaveBeenCalledWith(
        '/api/v1/stats/summary',
        withQuery({ convert: false, currency: 'EUR' }),
      )
    })

    it('marks converted amounts, names the rate day and what is left out', async () => {
      setCurrencyView('converted')
      const { getSpy } = mockStats(euroAndDollar, converted)
      renderApp('/')

      const income = await screen.findByRole('group', { name: 'Income' })
      expect(income).toHaveTextContent('≈')
      expect(within(income).getByText('approximately')).toBeInTheDocument()
      const note = await screen.findByRole('note')
      expect(note).toHaveTextContent('Converted to EUR. Newest rate used:')
      expect(note).toHaveTextContent('Not in the total: JPY')
      expect(getSpy).toHaveBeenCalledWith(
        '/api/v1/stats/summary',
        withQuery({ convert: true, currency: 'EUR' }),
      )
    })

    it('explains when there are no rates and goes back to separate currencies', async () => {
      setCurrencyView('converted')
      const { getSpy } = mockStats(euroAndDollar, noRates, 0)
      const user = userEvent.setup()
      renderApp('/')

      expect(await screen.findByText('No total to show yet')).toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Income' })).not.toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Show separate currencies' }))

      expect(await screen.findByRole('group', { name: 'Income' })).toBeInTheDocument()
      expect(screen.queryByText('No total to show yet')).not.toBeInTheDocument()
      expect(getSpy).toHaveBeenCalledWith('/api/v1/stats/summary', withQuery({ convert: false }))
    })

    it('switches with the buttons and remembers the choice in this browser', async () => {
      mockStats(euroAndDollar, converted)
      const user = userEvent.setup()
      renderApp('/')

      await user.click(await screen.findByRole('button', { name: 'One total in EUR' }))

      expect(await screen.findByRole('note')).toBeInTheDocument()
      expect(window.localStorage.getItem(CURRENCY_VIEW_STORAGE_KEY)).toBe('converted')
      expect(screen.getByRole('button', { name: 'One total in EUR' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    })

    it('hides the switch and shows plain amounts when every account is in the default currency', async () => {
      setCurrencyView('converted')
      mockStats(page([account('a', 'EUR')]), null)
      renderApp('/')

      // The accounts arrive after the first answer, so wait for the page to settle.
      await waitFor(() => {
        expect(screen.getByRole('group', { name: 'Income' })).not.toHaveTextContent('≈')
      })
      expect(screen.queryByRole('button', { name: 'Separate currencies' })).not.toBeInTheDocument()
      expect(screen.queryByRole('note')).not.toBeInTheDocument()
    })

    it('keeps the switch when the accounts cannot be loaded', async () => {
      mockApi({
        get: {
          '/api/v1/auth/me': okResult(testUser),
          '/api/v1/health': healthy(),
          '/api/v1/accounts': errorResult(500, 'SERVER_ERROR'),
          '/api/v1/stats/summary': okResult(summaryOf(1, 1, null)),
          '/api/v1/stats/by-category': okResult(categoriesOf(null)),
          '/api/v1/recurring/upcoming': okResult({
            start_date: '2026-03-02',
            end_date: '2026-03-08',
            occurrences: [],
            totals: [],
          }),
          '/api/v1/budgets': page([]),
          '/api/v1/transactions': page([]),
          '/api/v1/categories': page([]),
        },
      })
      renderApp('/')

      expect(await screen.findByRole('button', { name: 'Separate currencies' })).toBeInTheDocument()
    })
  })

  describe('reports', () => {
    it('hides the currency choice in the one-total view and brings it back', async () => {
      setCurrencyView('converted')
      const { getSpy } = mockStats(euroAndDollar, converted)
      const user = userEvent.setup()
      renderApp('/reports?currency=USD')

      expect(await screen.findByRole('note')).toHaveTextContent('Converted to EUR')
      expect(screen.queryByRole('combobox', { name: 'Currency' })).not.toBeInTheDocument()
      expect(getSpy).toHaveBeenCalledWith(
        '/api/v1/stats/by-category',
        withQuery({ convert: true, currency: 'EUR' }),
      )
      const table = await screen.findByRole('table', { name: 'Category totals' })
      expect(table).toHaveTextContent('≈')

      await user.click(screen.getByRole('button', { name: 'Separate currencies' }))

      // The earlier choice (USD, from the link) is still there.
      expect(await screen.findByRole('combobox', { name: 'Currency' })).toHaveTextContent('USD')
      expect(getSpy).toHaveBeenCalledWith(
        '/api/v1/stats/by-category',
        withQuery({ convert: false, currency: 'USD' }),
      )
    })

    it('explains when nothing could be converted instead of showing zeros', async () => {
      setCurrencyView('converted')
      mockStats(euroAndDollar, noRates, 0)
      renderApp('/reports')

      expect(await screen.findByText('No total to show yet')).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
      expect(screen.queryByRole('figure')).not.toBeInTheDocument()
    })
  })
})
