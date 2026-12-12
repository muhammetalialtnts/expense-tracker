import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import { formatIsoDate, todayInTimeZone } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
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

import type { RecurringPayment, UpcomingOccurrence, UpcomingPayments } from '../api'

const LIST_URL = '/api/v1/recurring'
const UPCOMING_URL = '/api/v1/recurring/upcoming'
const PAYMENT_URL = '/api/v1/recurring/{payment_id}'
const PAUSE_URL = '/api/v1/recurring/{payment_id}/pause'
const RESUME_URL = '/api/v1/recurring/{payment_id}/resume'
const PAY_URL = '/api/v1/recurring/{payment_id}/pay'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function makeAccount(n: number, name: string): Account {
  return {
    id: id(n),
    name,
    type: 'bank',
    currency: 'EUR',
    opening_balance_minor: 0,
    current_balance_minor: 0,
    is_archived: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }
}

function makeCategory(n: number, name: string, kind: Category['kind']): Category {
  return {
    id: id(n),
    name,
    kind,
    color: '#f97316',
    icon: 'house',
    parent_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }
}

const bank = makeAccount(1, 'Bank')
const housing = makeCategory(10, 'Housing', 'expense')
const salary = makeCategory(11, 'Salary', 'income')

function makePayment(n: number, overrides: Partial<RecurringPayment>): RecurringPayment {
  return {
    id: id(100 + n),
    name: 'Rent',
    type: 'expense',
    account_id: bank.id,
    category_id: housing.id,
    amount_minor: 95_000,
    currency: 'EUR',
    payee: 'Landlord',
    frequency: 'monthly',
    interval: 1,
    start_date: '2026-01-01',
    end_date: null,
    next_due_date: '2027-01-01',
    last_payment: null,
    is_subscription: false,
    catalogue_service_id: null,
    catalogue_plan_id: null,
    auto_post: false,
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const rent = makePayment(1, { auto_post: true })
const gym = makePayment(2, {
  name: 'Gym',
  amount_minor: 2990,
  frequency: 'weekly',
  interval: 2,
  status: 'paused',
  next_due_date: '2026-12-20',
})
const pay = makePayment(3, {
  name: 'Pay',
  type: 'income',
  category_id: salary.id,
  amount_minor: 300_000,
  frequency: 'daily',
  status: 'ended',
  next_due_date: null,
})

function occurrence(payment: RecurringPayment, dueDate: string, isOverdue = false) {
  const { id: paymentId, name, type, account_id, category_id, amount_minor, currency } = payment
  return {
    recurring_payment_id: paymentId,
    name,
    type,
    account_id,
    category_id,
    amount_minor,
    currency,
    payee: payment.payee,
    auto_post: payment.auto_post,
    due_date: dueDate,
    is_overdue: isOverdue,
  } satisfies UpcomingOccurrence
}

function upcoming(occurrences: UpcomingOccurrence[] = [], totals: UpcomingPayments['totals'] = []) {
  return okResult({
    start_date: '2026-12-11',
    end_date: '2027-01-09',
    occurrences,
    totals,
  } satisfies UpcomingPayments)
}

function page(data: readonly unknown[]) {
  return okResult({ data, meta: { page: 1, page_size: 100, total: data.length } })
}

type ApiRoutes = Parameters<typeof mockApi>[0]

function mockRecurring(
  list: () => MockResult,
  {
    accounts = [bank],
    upcomingResult = upcoming(),
    routes = {},
  }: {
    accounts?: Account[]
    upcomingResult?: MockResult
    routes?: Omit<ApiRoutes, 'get'>
  } = {},
) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/accounts': page(accounts),
      '/api/v1/categories': page([housing, salary]),
      [LIST_URL]: list,
      [UPCOMING_URL]: upcomingResult,
    },
    ...routes,
  })
}

async function openRecurring() {
  const user = userEvent.setup()
  const rendered = renderApp('/recurring')
  await screen.findByRole('heading', { level: 1, name: 'Recurring payments' })
  return { user, ...rendered }
}

const paymentRow = (name: string) =>
  within(screen.getByRole('list', { name: 'Recurring payments' })).getByRole('listitem', { name })

async function openActions(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(
    within(await waitFor(() => paymentRow(name))).getByRole('button', {
      name: `Actions for ${name}`,
    }),
  )
}

describe('recurring payments page', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lists payments with amount, schedule, status and next due date', async () => {
    mockRecurring(() => page([rent, gym, pay]))
    await openRecurring()

    await screen.findByRole('listitem', { name: 'Rent' })
    const rentRow = paymentRow('Rent')
    expect(rentRow).toHaveTextContent('Every month · Bank · Housing')
    expect(rentRow).toHaveTextContent(formatMoney(-95_000, 'EUR', { signDisplay: 'always' }))
    expect(rentRow).toHaveTextContent(`Next payment: ${formatIsoDate('2027-01-01')}`)
    expect(rentRow).toHaveTextContent('Active')
    expect(rentRow).toHaveTextContent('Auto-post')

    const gymRow = paymentRow('Gym')
    expect(gymRow).toHaveTextContent('Every 2 weeks')
    expect(gymRow).toHaveTextContent('Paused')
    expect(gymRow).not.toHaveTextContent('Auto-post')

    const payRow = paymentRow('Pay')
    expect(payRow).toHaveTextContent('Every day · Bank · Salary')
    expect(payRow).toHaveTextContent(formatMoney(300_000, 'EUR', { signDisplay: 'always' }))
    expect(payRow).toHaveTextContent('Ended')
    expect(payRow).toHaveTextContent('No more due dates')
  })

  it('offers only the actions that fit each status', async () => {
    mockRecurring(() => page([rent, gym, pay]))
    const { user } = await openRecurring()

    await openActions(user, 'Rent')
    expect(await screen.findByRole('menuitem', { name: 'Mark as paid' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Pause' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Resume' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    await openActions(user, 'Gym')
    expect(await screen.findByRole('menuitem', { name: 'Resume' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Mark as paid' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    await openActions(user, 'Pay')
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Pause' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Resume' })).not.toBeInTheDocument()
  })

  it('suggests adding an account first when there is none', async () => {
    mockRecurring(() => page([]), { accounts: [] })
    await openRecurring()

    expect(await screen.findByText('No recurring payments yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to accounts' })).toHaveAttribute(
      'href',
      '/accounts',
    )
    expect(screen.getByRole('button', { name: 'New recurring payment' })).toBeDisabled()
    expect(await screen.findByText('Nothing is due in this period.')).toBeInTheDocument()
  })

  it('offers a retry when loading fails', async () => {
    let calls = 0
    mockRecurring(() => {
      calls += 1
      return calls === 1 ? errorResult(500, 'INTERNAL_ERROR') : page([rent])
    })
    const { user } = await openRecurring()

    await screen.findByText('Could not load your recurring payments.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('listitem', { name: 'Rent' })).toBeInTheDocument()
  })

  it('shows the next 30 days with overdue items and totals per currency', async () => {
    mockRecurring(() => page([rent, gym]), {
      upcomingResult: upcoming(
        [
          occurrence(rent, '2026-12-01', true),
          occurrence(rent, '2027-01-01'),
          occurrence(
            makePayment(4, { name: 'Bonus', type: 'income', amount_minor: 5000 }),
            '2027-01-05',
          ),
        ],
        [{ currency: 'EUR', expense_minor: 190_000, income_minor: 5000 }],
      ),
    })
    await openRecurring()

    const list = await screen.findByRole('list', { name: 'Upcoming payments' })
    const overdue = within(list).getByRole('listitem', {
      name: `Rent, ${formatIsoDate('2026-12-01')}`,
    })
    expect(overdue).toHaveTextContent('Overdue')
    const next = within(list).getByRole('listitem', {
      name: `Rent, ${formatIsoDate('2027-01-01')}`,
    })
    expect(next).not.toHaveTextContent('Overdue')
    // Paying records the earliest unpaid date, so only that row offers it; "Bonus" isn't in the list.
    expect(within(overdue).getByRole('button', { name: 'Mark Rent as paid' })).toBeInTheDocument()
    expect(within(next).queryByRole('button')).not.toBeInTheDocument()
    expect(within(list).getAllByRole('button')).toHaveLength(1)

    const totals = screen.getByRole('definition')
    expect(totals).toHaveTextContent(`Out ${formatMoney(190_000, 'EUR')}`)
    expect(totals).toHaveTextContent(`In ${formatMoney(5000, 'EUR')}`)
  })

  it('offers a retry when the upcoming view fails', async () => {
    mockRecurring(() => page([rent]), { upcomingResult: errorResult(500, 'INTERNAL_ERROR') })
    await openRecurring()

    expect(await screen.findByText('Could not load upcoming payments.')).toBeInTheDocument()
  })

  it('adds a recurring expense', async () => {
    const { postSpy } = mockRecurring(() => page([]), {
      routes: { post: { [LIST_URL]: okResult(rent, 201) } },
    })
    const { user } = await openRecurring()
    await screen.findByText('No recurring payments yet')

    await user.click(screen.getByRole('button', { name: 'New recurring payment' }))
    const dialog = await screen.findByRole('dialog', { name: 'New recurring payment' })
    await user.type(within(dialog).getByLabelText('Name'), 'Gym')
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    expect(screen.queryByRole('option', { name: 'Salary' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('option', { name: 'Housing' }))
    await user.type(within(dialog).getByLabelText('Amount (EUR)'), '29,90')
    await user.click(within(dialog).getByRole('combobox', { name: 'Frequency' }))
    await user.click(await screen.findByRole('option', { name: 'Weekly' }))
    const interval = within(dialog).getByLabelText('Every how many weeks?')
    await user.clear(interval)
    expect(within(dialog).getByText('1 = Every week. At most 52.')).toBeInTheDocument()
    await user.type(interval, '2')
    expect(within(dialog).getByText('Every 2 weeks')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('First payment date')).toHaveAccessibleDescription(
      /^Every 2 weeks, on \w+day\. First payment: /,
    )
    await user.click(within(dialog).getByRole('switch', { name: 'Post automatically' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add recurring payment' }))

    expect(await screen.findByText('Recurring payment added.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(LIST_URL, {
      body: {
        name: 'Gym',
        type: 'expense',
        account_id: bank.id,
        category_id: housing.id,
        amount_minor: 2990,
        payee: null,
        frequency: 'weekly',
        interval: 2,
        start_date: todayInTimeZone(testUser.timezone),
        end_date: null,
        auto_post: true,
      },
    })
  })

  it('offers income categories for recurring income', async () => {
    mockRecurring(() => page([]))
    const { user } = await openRecurring()
    await screen.findByText('No recurring payments yet')

    await user.click(screen.getByRole('button', { name: 'New recurring payment' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('tab', { name: 'Income' }))
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))

    expect(await screen.findByRole('option', { name: 'Salary' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Housing' })).not.toBeInTheDocument()
  })

  it('shows the API’s explanation when it rejects a payment', async () => {
    mockRecurring(() => page([]), {
      routes: {
        post: {
          [LIST_URL]: errorResult(422, 'INVALID_RECURRING_PAYMENT', 'The schedule has no due date'),
        },
      },
    })
    const { user } = await openRecurring()
    await screen.findByText('No recurring payments yet')

    await user.click(screen.getByRole('button', { name: 'New recurring payment' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Name'), 'Gym')
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    await user.click(await screen.findByRole('option', { name: 'Housing' }))
    await user.type(within(dialog).getByLabelText('Amount (EUR)'), '5')
    await user.click(within(dialog).getByRole('button', { name: 'Add recurring payment' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The schedule has no due date',
    )
  })

  it('edits only the changed fields, with the type fixed', async () => {
    const { patchSpy } = mockRecurring(() => page([rent]), {
      routes: { patch: { [PAYMENT_URL]: okResult({ ...rent, amount_minor: 100_000 }) } },
    })
    const { user } = await openRecurring()

    await openActions(user, 'Rent')
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit recurring payment' })
    expect(within(dialog).queryByRole('tab')).not.toBeInTheDocument()
    expect(within(dialog).getByRole('switch', { name: 'Post automatically' })).toBeChecked()
    const amount = within(dialog).getByLabelText('Amount (EUR)')
    expect(amount).toHaveValue('950.00')
    await user.clear(amount)
    await user.type(amount, '1000')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Recurring payment saved.')).toBeInTheDocument()
    expect(patchSpy).toHaveBeenCalledWith(PAYMENT_URL, {
      params: { path: { payment_id: rent.id } },
      body: { amount_minor: 100_000 },
    })
  })

  it('pauses and resumes', async () => {
    const { postSpy } = mockRecurring(() => page([rent, gym]), {
      routes: {
        post: {
          [PAUSE_URL]: okResult({ ...rent, status: 'paused' }),
          [RESUME_URL]: okResult({ ...gym, status: 'active' }),
        },
      },
    })
    const { user } = await openRecurring()

    await openActions(user, 'Rent')
    await user.click(await screen.findByRole('menuitem', { name: 'Pause' }))
    expect(await screen.findByText('Rent paused.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(PAUSE_URL, { params: { path: { payment_id: rent.id } } })

    await openActions(user, 'Gym')
    await user.click(await screen.findByRole('menuitem', { name: 'Resume' }))
    expect(await screen.findByText('Gym resumed.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(RESUME_URL, { params: { path: { payment_id: gym.id } } })
  })

  it('explains a pause or resume that no longer fits the status', async () => {
    mockRecurring(() => page([rent, gym]), {
      routes: {
        post: {
          [PAUSE_URL]: errorResult(409, 'RECURRING_PAYMENT_NOT_ACTIVE'),
          [RESUME_URL]: errorResult(409, 'RECURRING_PAYMENT_NOT_PAUSED'),
        },
      },
    })
    const { user } = await openRecurring()

    await openActions(user, 'Rent')
    await user.click(await screen.findByRole('menuitem', { name: 'Pause' }))
    expect(await screen.findByText(/no longer active/)).toBeInTheDocument()

    await openActions(user, 'Gym')
    await user.click(await screen.findByRole('menuitem', { name: 'Resume' }))
    expect(await screen.findByText(/isn’t paused any more/)).toBeInTheDocument()
  })

  it('marks a payment as paid with an edited amount', async () => {
    const { postSpy } = mockRecurring(() => page([rent]), {
      routes: {
        post: {
          [PAY_URL]: okResult({ recurring_payment: { ...rent, next_due_date: '2027-02-01' } }),
        },
      },
    })
    const { user } = await openRecurring()

    await openActions(user, 'Rent')
    await user.click(await screen.findByRole('menuitem', { name: 'Mark as paid' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark Rent as paid' })
    expect(dialog).toHaveTextContent(formatIsoDate('2027-01-01'))
    const amount = within(dialog).getByLabelText('Amount (EUR)')
    expect(amount).toHaveValue('950.00')
    const today = todayInTimeZone(testUser.timezone)
    expect(within(dialog).getByLabelText('Paid on')).toHaveTextContent(formatIsoDate(today))
    await user.clear(amount)
    await user.type(amount, '975.50')
    await user.click(within(dialog).getByRole('button', { name: 'Mark as paid' }))

    expect(await screen.findByText('Rent marked as paid.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(PAY_URL, {
      params: { path: { payment_id: rent.id } },
      body: { amount_minor: 97_550, occurred_on: today },
    })
  })

  it('marks an overdue occurrence as paid from the upcoming view', async () => {
    const { postSpy } = mockRecurring(() => page([rent]), {
      upcomingResult: upcoming([occurrence(rent, '2026-12-01', true)]),
      routes: { post: { [PAY_URL]: okResult({ recurring_payment: rent }) } },
    })
    const { user } = await openRecurring()

    await user.click(await screen.findByRole('button', { name: 'Mark Rent as paid' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark Rent as paid' })
    await user.click(within(dialog).getByRole('button', { name: 'Mark as paid' }))

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(PAY_URL, expect.anything())
    })
  })

  it('explains an occurrence that was already paid', async () => {
    mockRecurring(() => page([rent]), {
      routes: { post: { [PAY_URL]: errorResult(409, 'OCCURRENCE_ALREADY_POSTED') } },
    })
    const { user } = await openRecurring()

    await openActions(user, 'Rent')
    await user.click(await screen.findByRole('menuitem', { name: 'Mark as paid' }))
    const dialog = await screen.findByRole('dialog', { name: 'Mark Rent as paid' })
    await user.click(within(dialog).getByRole('button', { name: 'Mark as paid' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already been paid')
  })

  describe('undoing the last payment', () => {
    const UNDO_URL = '/api/v1/recurring/{payment_id}/undo-pay'
    const paidRent = makePayment(1, {
      auto_post: true,
      next_due_date: '2027-02-01',
      last_payment: {
        transaction_id: id(900),
        occurrence_date: '2027-01-01',
        occurred_on: '2026-12-30',
        amount_minor: 97_550,
        currency: 'EUR',
      },
    })

    it('deletes its transaction and makes it due again', async () => {
      const { postSpy } = mockRecurring(() => page([paidRent]), {
        routes: { post: { [UNDO_URL]: okResult({ ...rent, auto_post: false }) } },
      })
      const { user } = await openRecurring()

      await openActions(user, 'Rent')
      await user.click(await screen.findByRole('menuitem', { name: 'Undo last payment' }))
      const dialog = await screen.findByRole('alertdialog', { name: 'Undo the last Rent payment?' })
      expect(dialog).toHaveTextContent(formatMoney(97_550, 'EUR'))
      expect(dialog).toHaveTextContent(formatIsoDate('2026-12-30'))
      expect(dialog).toHaveTextContent('automatic posting is turned off')
      await user.click(within(dialog).getByRole('button', { name: 'Undo payment' }))

      expect(await screen.findByText('Rent payment undone.')).toBeInTheDocument()
      expect(screen.getByText(/^Due again: .* Automatic posting was turned off\.$/)).toBeVisible()
      expect(postSpy).toHaveBeenCalledWith(UNDO_URL, {
        params: { path: { payment_id: rent.id } },
        body: { transaction_id: id(900) },
      })
    })

    it('explains when it is no longer the latest payment', async () => {
      mockRecurring(() => page([paidRent]), {
        routes: { post: { [UNDO_URL]: errorResult(409, 'NOT_LAST_RECURRING_PAYMENT') } },
      })
      const { user } = await openRecurring()

      await openActions(user, 'Rent')
      await user.click(await screen.findByRole('menuitem', { name: 'Undo last payment' }))
      const dialog = await screen.findByRole('alertdialog')
      await user.click(within(dialog).getByRole('button', { name: 'Undo payment' }))

      expect(await within(dialog).findByRole('alert')).toHaveTextContent('no longer the latest')
    })

    it('is not offered when nothing was paid', async () => {
      mockRecurring(() => page([rent]))
      const { user } = await openRecurring()

      await openActions(user, 'Rent')
      await screen.findByRole('menuitem', { name: 'Mark as paid' })
      expect(screen.queryByRole('menuitem', { name: 'Undo last payment' })).not.toBeInTheDocument()
    })
  })

  it('deletes after a confirmation that keeps past transactions', async () => {
    const { deleteSpy } = mockRecurring(() => page([rent]), {
      routes: { delete: { [PAYMENT_URL]: noContentResult() } },
    })
    const { user } = await openRecurring()

    await openActions(user, 'Rent')
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete Rent?' })
    expect(dialog).toHaveTextContent('Transactions it already recorded are kept')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Rent deleted.')).toBeInTheDocument()
    expect(deleteSpy).toHaveBeenCalledWith(PAYMENT_URL, {
      params: { path: { payment_id: rent.id } },
    })
  })
})
