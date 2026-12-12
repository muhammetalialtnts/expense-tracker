import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import type { Transaction } from '@/features/transactions/api'
import { todayInTimeZone } from '@/lib/dates'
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

import {
  AYSE_ID,
  BORA_ID,
  HOUSEHOLD_ID,
  id,
  leftMember,
  LEFT_ID,
  makeDetail,
  makeHousehold,
  makeSharedExpense,
  ME_ID,
  me,
  ayse,
  bora,
  pageOf,
} from '../test-data'

const TRANSACTIONS_URL = '/api/v1/transactions'
const TRANSACTION_URL = '/api/v1/transactions/{transaction_id}'
const SPLIT_URL = '/api/v1/transactions/{transaction_id}/split'
const HOUSEHOLDS_URL = '/api/v1/households'
const HOUSEHOLD_URL = '/api/v1/households/{household_id}'

const eur = (amountMinor: number) => formatMoney(amountMinor, 'EUR')

const bank: Account = {
  id: id(1),
  name: 'Bank',
  type: 'bank',
  currency: 'EUR',
  opening_balance_minor: 0,
  current_balance_minor: 0,
  is_archived: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}
const lira: Account = { ...bank, id: id(2), name: 'Lira account', currency: 'TRY' }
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
const salary: Category = { ...food, id: id(11), name: 'Salary', kind: 'income' }

const bakery: Transaction = {
  id: id(101),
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
}

function page(data: readonly unknown[]) {
  return okResult(pageOf(data))
}

const equalSplit = makeSharedExpense(1, {
  description: 'Groceries',
  amount_minor: 1250,
  split_mode: 'equal',
  payer_member_id: ME_ID,
  shares: [
    { member_id: ME_ID, amount_minor: 417 },
    { member_id: AYSE_ID, amount_minor: 417 },
    { member_id: BORA_ID, amount_minor: 416 },
  ],
})
const exactSplit = makeSharedExpense(2, {
  description: 'Groceries',
  amount_minor: 1250,
  split_mode: 'exact',
  payer_member_id: ME_ID,
  shares: [
    { member_id: ME_ID, amount_minor: 1000 },
    { member_id: AYSE_ID, amount_minor: 250 },
    { member_id: BORA_ID, amount_minor: 0 },
  ],
})

interface Options {
  households?: unknown[]
  detail?: ReturnType<typeof makeDetail>
  split?: MockResult
  transactions?: Transaction[]
  accounts?: Account[]
  routes?: Omit<Parameters<typeof mockApi>[0], 'get'>
}

/** Every write goes through here, in order, so a test can read the order the app used. */
function mockSplitServer({
  households = [makeHousehold()],
  detail = makeDetail(),
  split = errorResult(404, 'SPLIT_NOT_FOUND'),
  transactions = [bakery],
  accounts = [bank],
  routes = {},
}: Options = {}) {
  const calls: string[] = []
  const record = (name: string, result: MockResult) => (): MockResult => {
    calls.push(name)
    return result
  }
  const spies = mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/accounts': page(accounts),
      '/api/v1/categories': page([food, salary]),
      '/api/v1/tags': page([]),
      [TRANSACTIONS_URL]: page(transactions),
      [HOUSEHOLDS_URL]: page(households),
      [HOUSEHOLD_URL]: okResult(detail),
      [SPLIT_URL]: split,
      '/api/v1/transactions/{transaction_id}/receipts': okResult([]),
    },
    post: { [TRANSACTIONS_URL]: record('create', okResult(bakery, 201)), ...routes.post },
    patch: {
      [TRANSACTION_URL]: record('update', okResult({ ...bakery, amount_minor: 2000 })),
      ...routes.patch,
    },
    put: { [SPLIT_URL]: record('put split', okResult(equalSplit)), ...routes.put },
    delete: {
      [SPLIT_URL]: record('remove split', noContentResult()),
      [TRANSACTION_URL]: record('delete transaction', noContentResult()),
      ...routes.delete,
    },
  })
  return { ...spies, calls }
}

async function openTransactions() {
  const user = userEvent.setup()
  renderApp('/transactions')
  await screen.findByRole('heading', { level: 1, name: 'Transactions' })
  return user
}

async function openNewExpense(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'New transaction' }))
  const dialog = await screen.findByRole('dialog', { name: 'New transaction' })
  await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
  await user.click(await screen.findByRole('option', { name: 'Food' }))
  return dialog
}

async function openEdit(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('row', { name: /Bakery/ })
  await user.click(screen.getByRole('button', { name: 'Transaction actions' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
  return screen.findByRole('dialog', { name: 'Edit expense' })
}

const splitSwitch = (dialog: HTMLElement) =>
  within(dialog).findByRole('switch', { name: 'Split this expense' })

async function setAmount(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  amount: string,
) {
  const field = within(dialog).getByLabelText('Amount (EUR)')
  await user.clear(field)
  await user.type(field, amount)
}

describe('splitting in the transaction form', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('the section', () => {
    it('is not there for someone who is in no household', async () => {
      mockSplitServer({ households: [] })
      const user = await openTransactions()

      const dialog = await openNewExpense(user)

      expect(
        within(dialog).queryByRole('switch', { name: 'Split this expense' }),
      ).not.toBeInTheDocument()
    })

    it('is there for someone in a household, off by default', async () => {
      mockSplitServer()
      const user = await openTransactions()

      const dialog = await openNewExpense(user)

      expect(await splitSwitch(dialog)).not.toBeChecked()
      expect(within(dialog).queryByLabelText('What the others see')).not.toBeInTheDocument()
    })

    it('goes away when a new transaction becomes income, and its split is not sent', async () => {
      const { postSpy, putSpy } = mockSplitServer()
      const user = await openTransactions()
      const dialog = await openNewExpense(user)
      await user.click(await splitSwitch(dialog))

      await user.click(within(dialog).getByRole('tab', { name: 'Income' }))

      expect(
        within(dialog).queryByRole('switch', { name: 'Split this expense' }),
      ).not.toBeInTheDocument()
      await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
      await user.click(await screen.findByRole('option', { name: 'Salary' }))
      await setAmount(user, dialog, '10')
      await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))
      await waitFor(() => {
        expect(postSpy).toHaveBeenCalled()
      })
      expect(putSpy).not.toHaveBeenCalled()
    })

    it('asks which household when there are several', async () => {
      mockSplitServer({
        households: [makeHousehold(), makeHousehold({ id: id(901), name: 'Trip' })],
      })
      const user = await openTransactions()
      const dialog = await openNewExpense(user)

      await user.click(await splitSwitch(dialog))

      expect(await within(dialog).findByRole('combobox', { name: 'Household' })).toHaveTextContent(
        'Our flat',
      )
    })
  })

  describe('what members see', () => {
    it('prefills the description with the category name, never the payee or the note', async () => {
      mockSplitServer()
      const user = await openTransactions()
      const dialog = await openNewExpense(user)
      await user.type(within(dialog).getByLabelText('Payee (optional)'), 'Dr. Secret Clinic')
      await user.type(within(dialog).getByLabelText('Note (optional)'), 'private medical note')

      await user.click(await splitSwitch(dialog))

      const description = await within(dialog).findByLabelText('What the others see')
      expect(description).toHaveValue('Food')
      expect(description).toHaveAccessibleDescription(
        'Members see only this text, the amount, the date and the shares. They don’t see the payee, category, note, tags or receipts.',
      )
    })

    it('sends only the description the person ended up with', async () => {
      const { putSpy } = mockSplitServer()
      const user = await openTransactions()
      const dialog = await openNewExpense(user)
      await setAmount(user, dialog, '10')
      await user.click(await splitSwitch(dialog))
      const description = await within(dialog).findByLabelText('What the others see')
      await user.clear(description)
      await user.type(description, 'Weekly shop')
      await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))

      await waitFor(() => {
        expect(putSpy).toHaveBeenCalled()
      })
      expect(putSpy).toHaveBeenCalledWith(SPLIT_URL, {
        params: { path: { transaction_id: bakery.id } },
        body: {
          household_id: HOUSEHOLD_ID,
          description: 'Weekly shop',
          split_mode: 'equal',
          member_ids: [ME_ID, AYSE_ID, BORA_ID],
        },
      })
    })
  })

  describe('equal and exact shares', () => {
    it('previews each equal share exactly as the server will round them', async () => {
      mockSplitServer()
      const user = await openTransactions()
      const dialog = await openNewExpense(user)
      await setAmount(user, dialog, '10')

      await user.click(await splitSwitch(dialog))

      // 10.00 / 3: the extra cent goes to the member with the smallest id, the signed-in person.
      expect(await within(dialog).findByLabelText('Share of You')).toHaveTextContent(eur(334))
      expect(within(dialog).getByLabelText('Share of Ayşe')).toHaveTextContent(eur(333))
      expect(within(dialog).getByLabelText('Share of Bora')).toHaveTextContent(eur(333))
    })

    it('recalculates when people are unticked', async () => {
      mockSplitServer()
      const user = await openTransactions()
      const dialog = await openNewExpense(user)
      await setAmount(user, dialog, '10')
      await user.click(await splitSwitch(dialog))

      await user.click(await within(dialog).findByRole('checkbox', { name: 'Bora' }))

      expect(within(dialog).getByLabelText('Share of You')).toHaveTextContent(eur(500))
      expect(within(dialog).queryByLabelText('Share of Bora')).not.toBeInTheDocument()
    })

    it('asks for the amount first', async () => {
      mockSplitServer()
      const user = await openTransactions()
      const dialog = await openNewExpense(user)

      await user.click(await splitSwitch(dialog))

      expect(
        await within(dialog).findByText('Enter the amount above to see the shares.'),
      ).toBeInTheDocument()
    })

    it('shows what is left to share and does not save until it adds up', async () => {
      const { postSpy, putSpy } = mockSplitServer()
      const user = await openTransactions()
      const dialog = await openNewExpense(user)
      await setAmount(user, dialog, '10')
      await user.click(await splitSwitch(dialog))
      await user.click(await within(dialog).findByRole('radio', { name: 'Exact amounts' }))

      await user.type(within(dialog).getByLabelText('You, amount in EUR'), '6')
      expect(within(dialog).getByText(`Left to share: ${eur(400)}`)).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))

      expect(
        await within(dialog).findByText('The shares must add up to the amount of the expense.'),
      ).toBeInTheDocument()
      expect(postSpy).not.toHaveBeenCalled()

      await user.type(within(dialog).getByLabelText('Ayşe, amount in EUR'), '4')
      expect(within(dialog).getByText('Everything is shared out.')).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))

      await waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          SPLIT_URL,
          expect.objectContaining({
            body: expect.objectContaining({
              split_mode: 'exact',
              shares: [
                { member_id: ME_ID, amount_minor: 600 },
                { member_id: AYSE_ID, amount_minor: 400 },
                { member_id: BORA_ID, amount_minor: 0 },
              ],
            }) as unknown,
          }),
        )
      })
    })

    it('says when the shares add up to too much', async () => {
      mockSplitServer()
      const user = await openTransactions()
      const dialog = await openNewExpense(user)
      await setAmount(user, dialog, '10')
      await user.click(await splitSwitch(dialog))
      await user.click(await within(dialog).findByRole('radio', { name: 'Exact amounts' }))

      await user.type(within(dialog).getByLabelText('You, amount in EUR'), '12')

      expect(within(dialog).getByText(`${eur(200)} too much`)).toBeInTheDocument()
    })
  })

  describe('saving a new transaction', () => {
    it('creates it, then splits it', async () => {
      const { calls } = mockSplitServer()
      const user = await openTransactions()
      const dialog = await openNewExpense(user)
      await setAmount(user, dialog, '12,50')
      await user.click(await splitSwitch(dialog))
      await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))

      expect(await screen.findByText('Expense added.')).toBeInTheDocument()
      expect(calls).toEqual(['create', 'put split'])
    })

    it('keeps the transaction and never creates a second one when only the split fails', async () => {
      let splitFails = true
      // What the server would return for exactly what the form sent.
      const created = {
        ...bakery,
        payee: null,
        occurred_on: todayInTimeZone(testUser.timezone),
      }
      const { calls, postSpy } = mockSplitServer({
        routes: {
          post: {
            [TRANSACTIONS_URL]: () => {
              calls.push('create')
              return okResult(created, 201)
            },
          },
          put: {
            [SPLIT_URL]: () => {
              calls.push('put split')
              return splitFails
                ? errorResult(422, 'INVALID_SPLIT', 'Raw English')
                : okResult(equalSplit)
            },
          },
        },
      })
      const user = await openTransactions()
      const dialog = await openNewExpense(user)
      await setAmount(user, dialog, '12,50')
      await user.click(await splitSwitch(dialog))
      await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))

      const alert = await within(dialog).findByRole('alert')
      expect(alert).toHaveTextContent('The transaction was added, but it could not be split')
      expect(alert).toHaveTextContent('It is not split yet')
      expect(alert).not.toHaveTextContent('Raw English')
      // The dialog stays open, now editing the transaction that exists.
      expect(screen.getByRole('dialog', { name: 'Edit expense' })).toBeInTheDocument()
      expect(within(dialog).queryByRole('tab', { name: 'Income' })).not.toBeInTheDocument()

      splitFails = false
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Transaction saved.')).toBeInTheDocument()
      expect(postSpy).toHaveBeenCalledTimes(1)
      expect(calls).toEqual(['create', 'put split', 'put split'])
    })
  })

  describe('editing', () => {
    it('shows the saved split', async () => {
      mockSplitServer({ split: okResult(equalSplit) })
      const user = await openTransactions()

      const dialog = await openEdit(user)

      expect(await splitSwitch(dialog)).toBeChecked()
      expect(within(dialog).getByLabelText('What the others see')).toHaveValue('Groceries')
      expect(within(dialog).getByRole('radio', { name: 'Equally' })).toBeChecked()
      expect(await within(dialog).findByLabelText('Share of Bora')).toHaveTextContent(eur(416))
    })

    it('lets an equal split follow a new amount by itself', async () => {
      const { calls } = mockSplitServer({ split: okResult(equalSplit) })
      const user = await openTransactions()
      const dialog = await openEdit(user)
      await splitSwitch(dialog)
      await setAmount(user, dialog, '20')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Transaction saved.')).toBeInTheDocument()
      expect(calls).toEqual(['update'])
    })

    it('shares an exact split equally while the amount changes, then saves the new shares', async () => {
      const { calls, putSpy } = mockSplitServer({ split: okResult(exactSplit) })
      const user = await openTransactions()
      const dialog = await openEdit(user)
      await splitSwitch(dialog)
      await setAmount(user, dialog, '20')
      await user.clear(within(dialog).getByLabelText('You, amount in EUR'))
      await user.type(within(dialog).getByLabelText('You, amount in EUR'), '17.50')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Transaction saved.')).toBeInTheDocument()
      expect(calls).toEqual(['put split', 'update', 'put split'])
      expect(putSpy).toHaveBeenLastCalledWith(
        SPLIT_URL,
        expect.objectContaining({
          body: expect.objectContaining({
            shares: [
              { member_id: ME_ID, amount_minor: 1750 },
              { member_id: AYSE_ID, amount_minor: 250 },
              { member_id: BORA_ID, amount_minor: 0 },
            ],
          }) as unknown,
        }),
      )
    })

    it('puts the split back and reports the error when the change fails', async () => {
      const { calls, putSpy } = mockSplitServer({
        split: okResult(exactSplit),
        routes: {
          patch: {
            [TRANSACTION_URL]: () => {
              calls.push('update')
              return errorResult(500, 'INTERNAL_ERROR')
            },
          },
        },
      })
      const user = await openTransactions()
      const dialog = await openEdit(user)
      await splitSwitch(dialog)
      await setAmount(user, dialog, '20')
      await user.clear(within(dialog).getByLabelText('You, amount in EUR'))
      await user.type(within(dialog).getByLabelText('You, amount in EUR'), '17.50')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
      expect(calls).toEqual(['put split', 'update', 'put split'])
      expect(putSpy).toHaveBeenLastCalledWith(
        SPLIT_URL,
        expect.objectContaining({
          body: expect.objectContaining({
            split_mode: 'exact',
            shares: exactSplit.shares.map(({ member_id, amount_minor }) => ({
              member_id,
              amount_minor,
            })),
          }) as unknown,
        }),
      )
    })

    it('removes the split when the person turns it off', async () => {
      const { calls } = mockSplitServer({ split: okResult(equalSplit) })
      const user = await openTransactions()
      const dialog = await openEdit(user)
      await user.click(await splitSwitch(dialog))
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Transaction saved.')).toBeInTheDocument()
      expect(calls).toEqual(['remove split'])
    })

    it('says when a split could not be loaded and leaves it alone on save', async () => {
      const { calls } = mockSplitServer({ split: errorResult(500, 'INTERNAL_ERROR') })
      const user = await openTransactions()
      const dialog = await openEdit(user)

      expect(
        await within(dialog).findByText(
          'Could not load how this transaction is split. Saving will not change the split.',
        ),
      ).toBeInTheDocument()
      expect(
        within(dialog).queryByRole('switch', { name: 'Split this expense' }),
      ).not.toBeInTheDocument()
      await setAmount(user, dialog, '20')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Transaction saved.')).toBeInTheDocument()
      expect(calls).toEqual(['update'])
    })

    it('explains why a split expense cannot change currency', async () => {
      mockSplitServer({
        accounts: [bank, lira],
        split: okResult(equalSplit),
        routes: {
          patch: {
            [TRANSACTION_URL]: errorResult(409, 'SPLIT_CURRENCY_MISMATCH', 'Raw English'),
          },
        },
      })
      const user = await openTransactions()
      const dialog = await openEdit(user)
      await splitSwitch(dialog)
      await user.click(within(dialog).getByRole('combobox', { name: 'Account' }))
      await user.click(await screen.findByRole('option', { name: 'Lira account (TRY)' }))
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      const alert = await within(dialog).findByRole('alert')
      expect(alert).toHaveTextContent('can’t change currency')
      expect(alert).not.toHaveTextContent('Raw English')
    })

    it('keeps someone who left in the split but does not offer them to a new one', async () => {
      const withLeft = makeDetail({ members: [me, ayse, bora, leftMember] })
      const splitWithLeft = makeSharedExpense(3, {
        description: 'Groceries',
        amount_minor: 1250,
        shares: [
          { member_id: ME_ID, amount_minor: 625 },
          { member_id: LEFT_ID, amount_minor: 625 },
        ],
      })
      mockSplitServer({ detail: withLeft, split: okResult(splitWithLeft) })
      const user = await openTransactions()
      const dialog = await openEdit(user)

      const person = await within(dialog).findByRole('checkbox', { name: /Cem/ })
      expect(person).toBeChecked()
      expect(within(dialog).getByText(/Left/)).toBeInTheDocument()
    })

    it('does not offer someone who left when splitting for the first time', async () => {
      mockSplitServer({ detail: makeDetail({ members: [me, ayse, bora, leftMember] }) })
      const user = await openTransactions()
      const dialog = await openEdit(user)
      await user.click(await splitSwitch(dialog))

      expect(await within(dialog).findByRole('checkbox', { name: 'Bora' })).toBeInTheDocument()
      expect(within(dialog).queryByRole('checkbox', { name: /Cem/ })).not.toBeInTheDocument()
    })
  })

  describe('deleting a split transaction', () => {
    it('says it also disappears from the household', async () => {
      mockSplitServer({ split: okResult(equalSplit) })
      const user = await openTransactions()
      await screen.findByRole('row', { name: /Bakery/ })

      await user.click(screen.getByRole('button', { name: 'Transaction actions' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))

      const dialog = await screen.findByRole('alertdialog', { name: 'Delete this expense?' })
      expect(
        await within(dialog).findByText(/also disappear from the household/),
      ).toBeInTheDocument()
    })

    it('does not mention the household for an expense that is not split', async () => {
      mockSplitServer()
      const user = await openTransactions()
      await screen.findByRole('row', { name: /Bakery/ })

      await user.click(screen.getByRole('button', { name: 'Transaction actions' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))

      const dialog = await screen.findByRole('alertdialog', { name: 'Delete this expense?' })
      expect(dialog).not.toHaveTextContent('household')
    })
  })
})
