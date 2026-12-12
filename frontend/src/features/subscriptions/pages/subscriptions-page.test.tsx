import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Account } from '@/features/accounts/api'
import { setCurrencyView } from '@/features/exchange-rates/currency-view'
import type { Category } from '@/features/categories/api'
import type { RecurringPayment } from '@/features/recurring/api'
import { errorResult, healthy, mockApi, type MockResult, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import type { SubscriptionSummary } from '../api'

const STAMPS = { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }

const card: Account = {
  id: 'acc',
  name: 'Card',
  type: 'bank',
  currency: 'TRY',
  opening_balance_minor: 0,
  current_balance_minor: 0,
  is_archived: false,
  ...STAMPS,
}

function makeCategory(id: string, name: string): Category {
  return { id, name, kind: 'expense', color: '#22c55e', icon: 'tv', parent_id: null, ...STAMPS }
}

function makePayment(
  id: string,
  name: string,
  overrides: Partial<RecurringPayment>,
): RecurringPayment {
  return {
    id,
    name,
    type: 'expense',
    account_id: card.id,
    category_id: 'streaming',
    amount_minor: 10_000,
    currency: 'TRY',
    payee: name,
    frequency: 'monthly',
    interval: 1,
    start_date: '2026-12-20',
    end_date: null,
    next_due_date: '2026-12-20',
    last_payment: null,
    auto_post: true,
    status: 'active',
    is_subscription: true,
    catalogue_service_id: null,
    catalogue_plan_id: null,
    ...STAMPS,
    ...overrides,
  }
}

const spotify = makePayment('spotify', 'Spotify', { category_id: 'music', amount_minor: 11_500 })
const disney = makePayment('disney', 'Disney+', { amount_minor: 449_900, frequency: 'yearly' })
const netflix = makePayment('netflix', 'Netflix', { status: 'paused' })
const rent = makePayment('rent', 'Rent', { is_subscription: false })

const summary: SubscriptionSummary = {
  totals: [
    {
      currency: 'TRY',
      monthly_minor: 48_992,
      yearly_minor: 587_900,
      subscription_count: 2,
      categories: [
        { category_id: 'streaming', monthly_minor: 37_492 },
        { category_id: 'music', monthly_minor: 11_500 },
      ],
    },
  ],
  subscriptions: [
    { recurring_payment_id: 'disney', monthly_minor: 37_492, yearly_minor: 449_900 },
    { recurring_payment_id: 'spotify', monthly_minor: 11_500, yearly_minor: 138_000 },
    { recurring_payment_id: 'netflix', monthly_minor: 10_000, yearly_minor: 120_000 },
  ],
  conversion: null,
}

function page(data: readonly unknown[]) {
  return okResult({ data, meta: { page: 1, page_size: 100, total: data.length } })
}

function occurrence({ id, name, amount_minor, currency }: RecurringPayment) {
  return {
    recurring_payment_id: id,
    name,
    type: 'expense',
    account_id: card.id,
    category_id: 'music',
    amount_minor,
    currency,
    payee: name,
    auto_post: true,
    due_date: '2026-12-20',
    is_overdue: false,
  }
}

async function openPage({
  summaryResult = okResult(summary),
  accounts = [card],
}: { summaryResult?: MockResult; accounts?: Account[] } = {}) {
  mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/accounts': page(accounts),
      '/api/v1/categories': page([
        makeCategory('streaming', 'Streaming'),
        makeCategory('music', 'Music'),
      ]),
      '/api/v1/recurring': page([spotify, disney, netflix, rent]),
      '/api/v1/recurring/upcoming': okResult({
        start_date: '2026-12-12',
        end_date: '2027-01-10',
        occurrences: [occurrence(spotify), occurrence(rent)],
        totals: [],
      }),
      '/api/v1/subscriptions/summary': summaryResult,
      '/api/v1/subscriptions/catalogue': okResult({
        currency: 'TRY',
        categories: [],
        services: [],
      }),
    },
  })
  renderApp('/subscriptions')
  await screen.findByRole('heading', { level: 1, name: 'Subscriptions' })
  return userEvent.setup()
}

describe('subscriptions page', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setCurrencyView('separate')
  })

  it('shows one approximate total in the default currency when asked to', async () => {
    setCurrencyView('converted')
    await openPage({
      summaryResult: okResult({
        ...summary,
        totals: [{ ...summary.totals[0], currency: 'EUR', monthly_minor: 1_250 }],
        conversion: { rate_date: '2026-12-11', missing_currencies: ['JPY'] },
      }),
    })

    const monthly = await screen.findByRole('group', { name: 'Per month' })
    expect(monthly).toHaveTextContent('≈')
    expect(monthly).toHaveTextContent('12.50')
    expect(await screen.findByRole('note')).toHaveTextContent('Converted to EUR. Newest rate used:')
    expect(screen.getByRole('note')).toHaveTextContent('Not in the total: JPY')
    // The list keeps each subscription's own price.
    const list = await screen.findByRole('list', { name: 'Most expensive first' })
    expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent('115.00')
    expect(list).not.toHaveTextContent('≈')
  })

  it('explains when nothing could be converted and goes back to separate currencies', async () => {
    setCurrencyView('converted')
    const user = await openPage({
      summaryResult: okResult({
        ...summary,
        totals: [],
        conversion: { rate_date: null, missing_currencies: ['TRY'] },
      }),
    })

    expect(await screen.findByText('No total to show yet')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Per month' })).not.toBeInTheDocument()
    // The list holds the real amounts, so it stays.
    expect(screen.getByRole('list', { name: 'Most expensive first' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show separate currencies' }))

    expect(await screen.findByRole('group', { name: 'Per month' })).toBeInTheDocument()
  })

  it('shows the cost per month and year, by category', async () => {
    await openPage()

    expect(await screen.findByRole('group', { name: 'Per month' })).toHaveTextContent('489.92')
    expect(screen.getByRole('group', { name: 'Per year' })).toHaveTextContent('5,879.00')
    expect(screen.getByRole('group', { name: 'Active subscriptions' })).toHaveTextContent('2')
    const chart = screen.getByRole('figure', { name: 'Monthly cost by category in TRY' })
    const rows = within(chart).getAllByRole('row')
    expect(rows[1]).toHaveTextContent(/Streaming.*374\.92/)
    expect(rows[2]).toHaveTextContent(/Music.*115\.00/)
  })

  it('lists the most expensive first, paused ones last, without other payments', async () => {
    await openPage()

    const list = await screen.findByRole('list', { name: 'Most expensive first' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
      'Disney+',
      'Spotify',
      'Netflix',
    ])
    expect(rows[0]).toHaveTextContent(/374\.92 a month/)
    // Already monthly: nothing to convert.
    expect(rows[1]).not.toHaveTextContent('a month')
    expect(rows[2]).toHaveTextContent('Paused')
  })

  it('shows only subscriptions among the renewals', async () => {
    await openPage()

    const renewals = await screen.findByRole('list', { name: 'Upcoming renewals' })
    expect(within(renewals).getAllByRole('listitem')).toHaveLength(1)
    expect(renewals).toHaveTextContent(/Spotify.*Dec 20, 2026.*115\.00/)
  })

  it('opens the dialog of a row’s menu', async () => {
    const user = await openPage()

    await user.click(await screen.findByRole('button', { name: 'Actions for Spotify' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Spotify')
  })

  it('invites to add the first subscription', async () => {
    const user = await openPage({ summaryResult: okResult({ totals: [], subscriptions: [] }) })

    await user.click(await screen.findByRole('button', { name: 'Add your first subscription' }))

    expect(await screen.findByRole('dialog')).toHaveTextContent('Add a subscription')
  })

  it('asks for an account first', async () => {
    await openPage({
      summaryResult: okResult({ totals: [], subscriptions: [] }),
      accounts: [],
    })

    expect(await screen.findByRole('link', { name: 'Go to accounts' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add subscription' })).toBeDisabled()
  })

  it('says so when every subscription is paused', async () => {
    await openPage({
      summaryResult: okResult({
        totals: [],
        subscriptions: summary.subscriptions.filter(
          (item) => item.recurring_payment_id === 'netflix',
        ),
      }),
    })

    expect(await screen.findByText(/All your subscriptions are paused/)).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Active subscriptions' })).toHaveTextContent('0')
  })

  it('offers to retry when loading fails', async () => {
    await openPage({ summaryResult: errorResult(500, 'BOOM') })

    expect(await screen.findByText('Could not load your subscriptions.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
