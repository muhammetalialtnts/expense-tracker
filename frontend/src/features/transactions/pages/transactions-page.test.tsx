import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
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

import type { RecurringPayment } from '@/features/recurring/api'

import type { Transaction } from '../api'

const TRANSACTIONS_URL = '/api/v1/transactions'
const TRANSACTION_URL = '/api/v1/transactions/{transaction_id}'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function makeAccount(n: number, name: string, overrides: Partial<Account> = {}): Account {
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
    ...overrides,
  }
}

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

const bank = makeAccount(1, 'Bank')
const cash = makeAccount(2, 'Cash')
const food = makeCategory(10, 'Food')
const salary = makeCategory(11, 'Salary', { kind: 'income' })

function makeTransaction(n: number, overrides: Partial<Transaction>): Transaction {
  return {
    id: id(100 + n),
    type: 'expense',
    account_id: bank.id,
    to_account_id: null,
    category_id: food.id,
    amount_minor: 1250,
    currency: 'EUR',
    occurred_on: '2026-03-02',
    payee: 'Bakery',
    note: null,
    recurring_payment_id: null,
    occurrence_date: null,
    tags: [],
    receipt_count: 0,
    created_at: '2026-03-02T10:00:00Z',
    updated_at: '2026-03-02T10:00:00Z',
    ...overrides,
  }
}

const bakery = makeTransaction(1, {})
const pay = makeTransaction(2, {
  type: 'income',
  category_id: salary.id,
  amount_minor: 300_000,
  payee: 'Acme Ltd',
  occurred_on: '2026-03-01',
})
const topUp = makeTransaction(3, {
  type: 'transfer',
  category_id: null,
  to_account_id: cash.id,
  amount_minor: 5000,
  payee: null,
  note: 'ATM',
})

function page(data: readonly unknown[], total = data.length, pageNumber = 1) {
  return okResult({ data, meta: { page: pageNumber, page_size: 25, total } })
}

const RECURRING_URL = '/api/v1/recurring/{payment_id}'
const UNDO_URL = '/api/v1/recurring/{payment_id}/undo-pay'

interface ListInit {
  params: { query: Record<string, unknown> }
}

type ApiRoutes = Parameters<typeof mockApi>[0]

function mockTransactions(
  list: (query: Record<string, unknown>) => MockResult,
  {
    accounts = [bank, cash],
    recurringPayment,
    routes = {},
  }: {
    accounts?: Account[]
    recurringPayment?: RecurringPayment
    routes?: Omit<ApiRoutes, 'get'>
  } = {},
) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/accounts': page(accounts),
      '/api/v1/categories': page([food, salary]),
      '/api/v1/tags': page([]),
      [TRANSACTIONS_URL]: (init) => list((init as ListInit).params.query),
      ...(recurringPayment && { [RECURRING_URL]: okResult(recurringPayment) }),
    },
    ...routes,
  })
}

async function openTransactions(path = '/transactions') {
  const user = userEvent.setup()
  const rendered = renderApp(path)
  await screen.findByRole('heading', { level: 1, name: 'Transactions' })
  return { user, ...rendered }
}

const rowFor = (text: string) => screen.getByRole('row', { name: new RegExp(text) })

describe('transactions page', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lists transactions with signed amounts, categories and accounts', async () => {
    mockTransactions(() => page([bakery, pay, topUp]))
    await openTransactions()

    await screen.findByRole('row', { name: /Bakery/ })
    expect(rowFor('Bakery')).toHaveTextContent('Food')
    expect(rowFor('Bakery')).toHaveTextContent(formatMoney(-1250, 'EUR', { signDisplay: 'always' }))
    expect(rowFor('Acme')).toHaveTextContent(formatMoney(300_000, 'EUR', { signDisplay: 'always' }))
    const transfer = rowFor('ATM')
    expect(transfer).toHaveTextContent('Transfer')
    // "Bank → Cash": the arrow is labelled "to" for screen readers.
    expect(transfer).toHaveTextContent('BankCash')
    expect(within(transfer).getByLabelText('to')).toBeInTheDocument()
    expect(screen.getByText('1–3 of 3')).toBeInTheDocument()
  })

  it('shows a paperclip with the count only for transactions that have receipts', async () => {
    mockTransactions(() => page([{ ...bakery, receipt_count: 2 }, pay]))
    await openTransactions()

    await screen.findByRole('row', { name: /Bakery/ })
    expect(rowFor('Bakery')).toHaveTextContent('2 receipts')
    expect(rowFor('Acme')).not.toHaveTextContent('receipt')
  })

  it('offers receipts when editing, and a hint when adding', async () => {
    mockTransactions(() => page([bakery]))
    const { user } = await openTransactions()
    await screen.findByRole('row', { name: /Bakery/ })

    await user.click(within(rowFor('Bakery')).getByRole('button', { name: 'Transaction actions' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    const editing = await screen.findByRole('dialog', { name: 'Edit expense' })
    expect(within(editing).getByRole('heading', { name: 'Receipts' })).toBeInTheDocument()
    expect(within(editing).getByRole('button', { name: 'Add receipt' })).toBeInTheDocument()
    await user.click(within(editing).getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('button', { name: 'New transaction' }))
    const adding = await screen.findByRole('dialog', { name: 'New transaction' })
    expect(within(adding).queryByRole('heading', { name: 'Receipts' })).not.toBeInTheDocument()
    expect(within(adding).getByText(/Save the transaction first/)).toBeInTheDocument()
  })

  it('sends the filters in the URL to the API', async () => {
    const { getSpy } = mockTransactions(() => page([pay]))
    await openTransactions(`/transactions?type=income&q=acme&account=${bank.id}&sort=-amount`)

    await screen.findByRole('row', { name: /Acme/ })
    expect(getSpy).toHaveBeenCalledWith(TRANSACTIONS_URL, {
      params: {
        query: expect.objectContaining({
          type: 'income',
          q: 'acme',
          account_id: bank.id,
          sort: '-amount',
          page: 1,
        }) as unknown,
      },
    })
    expect(screen.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Income')
    expect(screen.getByRole('searchbox', { name: 'Search payee and note' })).toHaveValue('acme')
  })

  it('puts filter, sort and page changes in the URL', async () => {
    mockTransactions((query) => page([bakery], 60, Number(query.page)))
    const { user, router } = await openTransactions()
    await screen.findByRole('row', { name: /Bakery/ })

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=2')
    })

    await user.click(screen.getByRole('combobox', { name: 'Type' }))
    await user.click(await screen.findByRole('option', { name: 'Expense' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?type=expense')
    })

    await user.click(screen.getByRole('button', { name: /Amount/ }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?type=expense&sort=-amount')
    })
    expect(screen.getByRole('columnheader', { name: /Amount/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    )

    await user.type(screen.getByRole('searchbox', { name: 'Search payee and note' }), 'rent')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?type=expense&q=rent&sort=-amount')
    })

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?sort=-amount')
    })
    expect(screen.getByRole('searchbox', { name: 'Search payee and note' })).toHaveValue('')
  })

  it('suggests adding an account first when there is none', async () => {
    mockTransactions(() => page([]), { accounts: [] })
    await openTransactions()

    expect(await screen.findByText('No transactions yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to accounts' })).toHaveAttribute(
      'href',
      '/accounts',
    )
    expect(screen.getByRole('button', { name: 'New transaction' })).toBeDisabled()
  })

  it('offers to clear filters when nothing matches', async () => {
    mockTransactions(() => page([]))
    await openTransactions('/transactions?q=nothing')

    expect(await screen.findByText('No matching transactions')).toBeInTheDocument()
  })

  it('offers a retry when loading fails', async () => {
    let calls = 0
    mockTransactions(() => {
      calls += 1
      return calls === 1 ? errorResult(500, 'INTERNAL_ERROR') : page([bakery])
    })
    const { user } = await openTransactions()

    await screen.findByText('Could not load your transactions.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('row', { name: /Bakery/ })).toBeInTheDocument()
  })

  it('adds an expense', async () => {
    const { postSpy } = mockTransactions(() => page([]), {
      routes: { post: { [TRANSACTIONS_URL]: okResult(bakery, 201) } },
    })
    const { user } = await openTransactions()
    await screen.findByText('No transactions yet')

    await user.click(screen.getByRole('button', { name: 'New transaction' }))
    const dialog = await screen.findByRole('dialog', { name: 'New transaction' })
    expect(within(dialog).getByRole('combobox', { name: 'Account' })).toHaveTextContent('Bank')
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    await user.click(await screen.findByRole('option', { name: 'Food' }))
    await user.type(within(dialog).getByLabelText('Amount (EUR)'), '12,50')
    await user.type(within(dialog).getByLabelText('Payee (optional)'), 'Bakery')
    await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))

    expect(await screen.findByText('Expense added.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(TRANSACTIONS_URL, {
      body: {
        type: 'expense',
        account_id: bank.id,
        category_id: food.id,
        amount_minor: 1250,
        occurred_on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as unknown,
        payee: 'Bakery',
        note: null,
        tag_ids: [],
      },
    })
  })

  it('adds a transfer between two accounts', async () => {
    const { postSpy } = mockTransactions(() => page([]), {
      routes: { post: { [TRANSACTIONS_URL]: okResult(topUp, 201) } },
    })
    const { user } = await openTransactions()
    await screen.findByText('No transactions yet')

    await user.click(screen.getByRole('button', { name: 'New transaction' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('tab', { name: 'Transfer' }))
    await user.click(within(dialog).getByRole('combobox', { name: 'To account' }))
    await user.click(await screen.findByRole('option', { name: 'Cash (EUR)' }))
    await user.type(within(dialog).getByLabelText('Amount (EUR)'), '50')
    await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))

    expect(await screen.findByText('Transfer added.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(TRANSACTIONS_URL, {
      body: expect.objectContaining({
        type: 'transfer',
        account_id: bank.id,
        to_account_id: cash.id,
        amount_minor: 5000,
      }) as unknown,
    })
  })

  it('shows the API’s explanation when it rejects a transaction', async () => {
    mockTransactions(() => page([]), {
      routes: {
        post: {
          [TRANSACTIONS_URL]: errorResult(
            422,
            'INVALID_TRANSACTION',
            'The category does not exist',
          ),
        },
      },
    })
    const { user } = await openTransactions()
    await screen.findByText('No transactions yet')

    await user.click(screen.getByRole('button', { name: 'New transaction' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    await user.click(await screen.findByRole('option', { name: 'Food' }))
    await user.type(within(dialog).getByLabelText('Amount (EUR)'), '5')
    await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The category does not exist',
    )
  })

  it('edits only the changed fields', async () => {
    const { patchSpy } = mockTransactions(() => page([bakery]), {
      routes: { patch: { [TRANSACTION_URL]: okResult({ ...bakery, amount_minor: 1500 }) } },
    })
    const { user } = await openTransactions()
    await screen.findByRole('row', { name: /Bakery/ })

    await user.click(within(rowFor('Bakery')).getByRole('button', { name: 'Transaction actions' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit expense' })
    expect(within(dialog).queryByRole('tab')).not.toBeInTheDocument()
    const amount = within(dialog).getByLabelText('Amount (EUR)')
    expect(amount).toHaveValue('12.50')
    await user.clear(amount)
    await user.type(amount, '15')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Transaction saved.')).toBeInTheDocument()
    expect(patchSpy).toHaveBeenCalledWith(TRANSACTION_URL, {
      params: { path: { transaction_id: bakery.id } },
      body: { amount_minor: 1500 },
    })
  })

  it('deletes after confirmation', async () => {
    const { deleteSpy } = mockTransactions(() => page([bakery]), {
      routes: { delete: { [TRANSACTION_URL]: noContentResult() } },
    })
    const { user } = await openTransactions()
    await screen.findByRole('row', { name: /Bakery/ })

    await user.click(within(rowFor('Bakery')).getByRole('button', { name: 'Transaction actions' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete this expense?' })
    expect(dialog).toHaveTextContent('Bakery')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Expense deleted.')).toBeInTheDocument()
    expect(deleteSpy).toHaveBeenCalledWith(TRANSACTION_URL, {
      params: { path: { transaction_id: bakery.id } },
    })
  })

  describe('deleting a transaction that paid a recurring payment', () => {
    const rentPaid = makeTransaction(5, {
      payee: 'Landlord',
      recurring_payment_id: id(500),
      occurrence_date: '2026-03-01',
    })
    const rent: RecurringPayment = {
      id: id(500),
      name: 'Rent',
      type: 'expense',
      account_id: bank.id,
      category_id: food.id,
      amount_minor: 1250,
      currency: 'EUR',
      payee: 'Landlord',
      frequency: 'monthly',
      interval: 1,
      start_date: '2026-03-01',
      end_date: null,
      next_due_date: '2026-04-01',
      is_subscription: false,
      catalogue_service_id: null,
      catalogue_plan_id: null,
      last_payment: {
        transaction_id: rentPaid.id,
        occurrence_date: '2026-03-01',
        occurred_on: rentPaid.occurred_on,
        amount_minor: 1250,
        currency: 'EUR',
      },
      auto_post: false,
      status: 'active',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    }

    async function openDelete(recurringPayment: RecurringPayment) {
      const spies = mockTransactions(() => page([rentPaid]), {
        recurringPayment,
        routes: {
          delete: { [TRANSACTION_URL]: noContentResult() },
          post: { [UNDO_URL]: okResult({ ...rent, next_due_date: '2026-03-01' }) },
        },
      })
      const { user } = await openTransactions()
      await screen.findByRole('row', { name: /Landlord/ })
      await user.click(
        within(rowFor('Landlord')).getByRole('button', { name: 'Transaction actions' }),
      )
      await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
      const dialog = await screen.findByRole('alertdialog')
      const confirm = async () => {
        await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
      }
      return { user, dialog, confirm, ...spies }
    }

    it('makes the payment due again by default', async () => {
      const { dialog, confirm, postSpy, deleteSpy } = await openDelete(rent)

      expect(
        await within(dialog).findByRole('switch', { name: 'Make Rent due again' }),
      ).toBeChecked()
      await confirm()

      expect(await screen.findByText('Rent payment undone.')).toBeInTheDocument()
      expect(postSpy).toHaveBeenCalledWith(UNDO_URL, {
        params: { path: { payment_id: rent.id } },
        body: { transaction_id: rentPaid.id },
      })
      expect(deleteSpy).not.toHaveBeenCalled()
    })

    it('can keep the payment as paid', async () => {
      const { user, dialog, confirm, postSpy, deleteSpy } = await openDelete(rent)

      await user.click(await within(dialog).findByRole('switch', { name: 'Make Rent due again' }))
      await confirm()

      expect(await screen.findByText('Expense deleted.')).toBeInTheDocument()
      expect(deleteSpy).toHaveBeenCalled()
      expect(postSpy).not.toHaveBeenCalled()
    })

    it('says an earlier payment stays paid', async () => {
      const laterPayment = { ...rent.last_payment, transaction_id: id(999) }
      const { dialog, confirm } = await openDelete({
        ...rent,
        last_payment: laterPayment as RecurringPayment['last_payment'],
      })

      expect(await within(dialog).findByText(/^Rent stays paid for/)).toBeInTheDocument()
      expect(within(dialog).queryByRole('switch')).not.toBeInTheDocument()
      await confirm()

      expect(await screen.findByText('Expense deleted.')).toBeInTheDocument()
    })
  })
})
