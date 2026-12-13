import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import { setActiveLanguage } from '@/i18n/current'
import { formatMoney } from '@/lib/money'
import {
  callsTo,
  errorResult,
  healthy,
  mockApi,
  noContentResult,
  okResult,
  testUser,
} from '@/test/api-mock'
import { renderApp } from '@/test/render'

import type { Balances } from '../ledger-api'
import {
  AYSE_ID,
  BORA_ID,
  HOUSEHOLD_ID,
  makeBalances,
  makeDetail,
  makeHousehold,
  makeSettlement,
  makeSharedExpense,
  ME_ID,
  pageOf,
} from '../test-data'

const HOUSEHOLD_URL = '/api/v1/households/{household_id}'
const BALANCES_URL = `${HOUSEHOLD_URL}/balances`
const EXPENSES_URL = `${HOUSEHOLD_URL}/expenses`
const SETTLEMENTS_URL = `${HOUSEHOLD_URL}/settlements`
const ADD_URL = `${SETTLEMENTS_URL}/{settlement_id}/account`
const SETTLEMENT_URL = `${SETTLEMENTS_URL}/{settlement_id}`
const INVITES_URL = `${HOUSEHOLD_URL}/invites`
const INVITE_URL = `${INVITES_URL}/{invite_id}`
const LEAVE_URL = `${HOUSEHOLD_URL}/leave`

const eur = (amountMinor: number) => formatMoney(amountMinor, 'EUR')

const euroAccount: Account = {
  id: '00000000-0000-4000-8000-000000000901',
  name: 'Wallet',
  type: 'cash',
  currency: 'EUR',
  opening_balance_minor: 0,
  current_balance_minor: 0,
  is_archived: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}
const liraAccount: Account = {
  ...euroAccount,
  id: `${euroAccount.id.slice(0, -1)}2`,
  currency: 'TRY',
}
const food: Category = {
  id: '00000000-0000-4000-8000-000000000911',
  name: 'Food',
  kind: 'expense',
  parent_id: null,
  icon: 'utensils',
  color: '#f97316',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

async function chooseFood(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
  await user.click(await within(dialog).findByRole('combobox', { name: 'Category' }))
  await user.click(await screen.findByRole('option', { name: 'Food' }))
}

type ApiRoutes = Parameters<typeof mockApi>[0]

interface Options {
  balances?: Balances
  settlements?: unknown[]
  expenses?: unknown[]
  invites?: unknown[]
  detail?: ReturnType<typeof makeDetail>
  routes?: Omit<ApiRoutes, 'get'>
  get?: ApiRoutes['get']
}

function mockHousehold({
  balances = makeBalances(),
  settlements = [],
  expenses = [],
  invites = [],
  detail = makeDetail(),
  routes = {},
  get = {},
}: Options = {}) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/households': okResult(pageOf([makeHousehold()])),
      [HOUSEHOLD_URL]: okResult(detail),
      [BALANCES_URL]: okResult(balances),
      [EXPENSES_URL]: okResult(pageOf(expenses)),
      [SETTLEMENTS_URL]: okResult(pageOf(settlements)),
      [INVITES_URL]: okResult(pageOf(invites)),
      '/api/v1/accounts': okResult(pageOf([euroAccount, liraAccount])),
      '/api/v1/categories': okResult(pageOf([food])),
      ...get,
    },
    ...routes,
  })
}

async function openHousehold() {
  const user = userEvent.setup()
  const rendered = renderApp(`/households/${HOUSEHOLD_ID}`)
  await screen.findByRole('heading', { level: 1, name: 'Our flat' })
  return { user, ...rendered }
}

function payment(from: string, to: string, amountMinor: number, currency = 'EUR') {
  return { from_member_id: from, to_member_id: to, amount_minor: amountMinor, currency }
}

describe('household page', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('balances', () => {
    it('comes first and says who owes whom from the signed-in person’s side, per currency', async () => {
      mockHousehold({
        balances: makeBalances([
          payment(ME_ID, AYSE_ID, 25_000, 'GBP'),
          payment(BORA_ID, ME_ID, 1_200, 'EUR'),
          payment(AYSE_ID, BORA_ID, 500, 'USD'),
        ]),
      })
      await openHousehold()

      expect(
        await screen.findByText(`You owe Ayşe ${formatMoney(25_000, 'GBP')}`),
      ).toBeInTheDocument()
      expect(screen.getByText(`Bora owes you ${eur(1_200)}`)).toBeInTheDocument()
      expect(screen.getByText(`Ayşe owes Bora ${formatMoney(500, 'USD')}`)).toBeInTheDocument()
      expect(screen.getByText('You are all square in USD')).toBeInTheDocument()

      const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
      expect(headings[0]).toBe('Who owes whom')
    })

    it('says the person is all square when nothing is owed', async () => {
      mockHousehold()
      await openHousehold()

      expect(await screen.findByText('You are all square')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Settle up' })).not.toBeInTheDocument()
    })

    it('offers a retry when the balances cannot be loaded', async () => {
      mockHousehold({ get: { [BALANCES_URL]: errorResult(500, 'INTERNAL_ERROR') } })
      await openHousehold()

      expect(await screen.findByText('Could not load the balances.')).toBeInTheDocument()
    })
  })

  describe('settling up', () => {
    it('records a payment from a suggestion, prefilled and editable, in the only account with its currency', async () => {
      const { postSpy } = mockHousehold({
        balances: makeBalances([payment(ME_ID, AYSE_ID, 2_500)]),
        routes: { post: { [SETTLEMENTS_URL]: okResult(makeSettlement(1), 201) } },
      })
      const { user } = await openHousehold()

      await user.click(await screen.findByRole('button', { name: 'Settle up' }))
      const dialog = await screen.findByRole('dialog', { name: 'Settle up' })
      expect(dialog).toHaveTextContent('takes the money out of your account as an expense')
      const amount = await within(dialog).findByLabelText('Amount in EUR')
      expect(amount).toHaveValue('25.00')
      await user.clear(amount)
      await user.type(amount, '20')
      await chooseFood(user, dialog)
      await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))

      expect(await screen.findByText('Payment recorded.')).toBeInTheDocument()
      expect(postSpy).toHaveBeenCalledWith(SETTLEMENTS_URL, {
        params: { path: { household_id: HOUSEHOLD_ID } },
        body: {
          account_id: euroAccount.id,
          category_id: food.id,
          from_member_id: ME_ID,
          to_member_id: AYSE_ID,
          amount_minor: 2_000,
          currency: 'EUR',
          occurred_on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as unknown,
        },
      })
    })

    it('records money coming in the other way round when the other person owes', async () => {
      const { postSpy } = mockHousehold({
        balances: makeBalances([payment(BORA_ID, ME_ID, 1_200)]),
        routes: { post: { [SETTLEMENTS_URL]: okResult(makeSettlement(1), 201) } },
      })
      const { user } = await openHousehold()

      await user.click(await screen.findByRole('button', { name: 'Settle up' }))
      const dialog = await screen.findByRole('dialog', { name: 'Settle up' })
      const submit = await within(dialog).findByRole('button', { name: 'Record payment' })
      expect(within(dialog).queryByRole('combobox', { name: 'Category' })).not.toBeInTheDocument()
      await user.click(submit)

      await waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(
          SETTLEMENTS_URL,
          expect.objectContaining({
            body: expect.objectContaining({
              from_member_id: BORA_ID,
              to_member_id: ME_ID,
              account_id: euroAccount.id,
              category_id: null,
            }) as unknown,
          }),
        )
      })
    })

    it('does not save an amount of zero and explains it', async () => {
      const { postSpy } = mockHousehold({
        balances: makeBalances([payment(ME_ID, AYSE_ID, 2_500)]),
      })
      const { user } = await openHousehold()

      await user.click(await screen.findByRole('button', { name: 'Settle up' }))
      const dialog = await screen.findByRole('dialog', { name: 'Settle up' })
      const amount = await within(dialog).findByLabelText('Amount in EUR')
      await user.clear(amount)
      await user.type(amount, '0')
      await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))

      expect(await within(dialog).findByText('Enter an amount above zero.')).toBeInTheDocument()
      expect(postSpy).not.toHaveBeenCalled()
    })

    it('shows the server’s refusal in plain words', async () => {
      mockHousehold({
        balances: makeBalances([payment(ME_ID, AYSE_ID, 2_500)]),
        routes: {
          post: { [SETTLEMENTS_URL]: errorResult(422, 'INVALID_SETTLEMENT', 'Raw English') },
        },
      })
      const { user } = await openHousehold()

      await user.click(await screen.findByRole('button', { name: 'Settle up' }))
      const dialog = await screen.findByRole('dialog', { name: 'Settle up' })
      await chooseFood(user, dialog)
      await user.click(within(dialog).getByRole('button', { name: 'Record payment' }))

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'This payment can’t be recorded',
      )
    })

    it('asks for an account first when there is none in the currency of the debt', async () => {
      mockHousehold({ balances: makeBalances([payment(ME_ID, AYSE_ID, 2_500, 'GBP')]) })
      const { user } = await openHousehold()

      await user.click(await screen.findByRole('button', { name: 'Settle up' }))
      const dialog = await screen.findByRole('dialog', { name: 'Settle up' })

      expect(await within(dialog).findByText(/You have no account in GBP/)).toBeInTheDocument()
      expect(within(dialog).getByRole('link', { name: 'Go to accounts' })).toBeInTheDocument()
      expect(
        within(dialog).queryByRole('button', { name: 'Record payment' }),
      ).not.toBeInTheDocument()
    })
  })

  describe('payments between members', () => {
    it('lets only the person who recorded a payment delete it, after confirming', async () => {
      const mine = makeSettlement(1, { amount_minor: 2_500 })
      const theirs = makeSettlement(2, {
        from_member_id: BORA_ID,
        to_member_id: AYSE_ID,
        amount_minor: 700,
        recorded_by_member_id: BORA_ID,
      })
      const { deleteSpy } = mockHousehold({
        settlements: [mine, theirs],
        routes: { delete: { [SETTLEMENT_URL]: noContentResult() } },
      })
      const { user } = await openHousehold()

      const list = await screen.findByRole('list', { name: 'Payments' })
      expect(within(list).getAllByRole('listitem')).toHaveLength(2)
      expect(within(list).getAllByRole('button')).toHaveLength(1)
      await user.click(within(list).getByRole('button', { name: /Delete payment/ }))
      const dialog = await screen.findByRole('alertdialog', { name: 'Delete this payment?' })
      expect(deleteSpy).not.toHaveBeenCalled()
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

      expect(await screen.findByText('Payment deleted.')).toBeInTheDocument()
      expect(deleteSpy).toHaveBeenCalledWith(SETTLEMENT_URL, {
        params: { path: { household_id: HOUSEHOLD_ID, settlement_id: mine.id } },
      })
    })

    it('lets the person who received a payment add it to their own account', async () => {
      const received = makeSettlement(3, {
        from_member_id: AYSE_ID,
        to_member_id: ME_ID,
        recorded_by_member_id: AYSE_ID,
        is_in_my_account: false,
        can_add_to_account: true,
      })
      const { postSpy } = mockHousehold({
        settlements: [received],
        routes: { post: { [ADD_URL]: okResult({ ...received, is_in_my_account: true }) } },
      })
      const { user } = await openHousehold()

      await user.click(await screen.findByRole('button', { name: /Add to my account/ }))
      const dialog = await screen.findByRole('dialog', { name: 'Add to my account' })
      expect(dialog).toHaveTextContent('does not count as income')
      await user.click(await within(dialog).findByRole('button', { name: 'Add to account' }))

      expect(await screen.findByText('Added to your account.')).toBeInTheDocument()
      expect(postSpy).toHaveBeenCalledWith(ADD_URL, {
        params: { path: { household_id: HOUSEHOLD_ID, settlement_id: received.id } },
        body: { account_id: euroAccount.id, category_id: null },
      })
    })

    it('says so when there are no payments', async () => {
      mockHousehold()
      await openHousehold()

      expect(await screen.findByText('No payments recorded yet.')).toBeInTheDocument()
    })
  })

  describe('shared expenses', () => {
    it('shows the person’s own share and everyone’s on request', async () => {
      const { user } = await (async () => {
        mockHousehold({ expenses: [makeSharedExpense(1)] })
        return openHousehold()
      })()

      const list = await screen.findByRole('list', { name: 'Shared expenses' })
      expect(within(list).getByText('Groceries')).toBeInTheDocument()
      expect(within(list).getByText(/Paid by Ayşe/)).toBeInTheDocument()
      expect(within(list).getByText(`Your share ${eur(1000)}`)).toBeInTheDocument()
      expect(within(list).getByText(eur(3000))).toBeInTheDocument()

      await user.click(within(list).getByRole('button', { name: 'Show everyone’s shares' }))
      const shares = within(list).getByRole('list', { name: 'Shares of Groceries' })
      expect(within(shares).getAllByRole('listitem')).toHaveLength(3)
      expect(within(shares).getByText('Bora')).toBeInTheDocument()
    })

    it('says when the person is not part of an expense', async () => {
      mockHousehold({
        expenses: [
          makeSharedExpense(1, {
            shares: [
              { member_id: AYSE_ID, amount_minor: 1500 },
              { member_id: BORA_ID, amount_minor: 1500 },
            ],
          }),
        ],
      })
      await openHousehold()

      expect(await screen.findByText('You are not part of this expense')).toBeInTheDocument()
    })

    it('explains how to share something when nothing is shared yet', async () => {
      mockHousehold()
      await openHousehold()

      expect(await screen.findByText(/Nothing is shared yet/)).toBeInTheDocument()
    })
  })

  describe('people', () => {
    it('lists the people, marking the signed-in person and those who left', async () => {
      mockHousehold({
        detail: makeDetail({
          members: [
            ...makeDetail().members,
            {
              ...makeDetail().members[2],
              id: 'gone',
              display_name: 'Cem',
              is_active: false,
              left_at: '2026-02-01T00:00:00Z',
            } as never,
          ],
        }),
      })
      await openHousehold()

      const list = await screen.findByRole('list', { name: 'People in this household' })
      const names = within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
      expect(names).toEqual(['You', 'Ayşe', 'Bora', 'CemLeft'])
    })
  })

  describe('leaving', () => {
    it('explains that debts must be settled first when the balance is not zero', async () => {
      mockHousehold({
        routes: { post: { [LEAVE_URL]: errorResult(409, 'BALANCE_NOT_ZERO', 'Raw English') } },
      })
      const { user } = await openHousehold()

      await user.click(await screen.findByRole('button', { name: 'Leave household' }))
      const dialog = await screen.findByRole('alertdialog', { name: 'Leave Our flat?' })
      await user.click(within(dialog).getByRole('button', { name: 'Leave' }))

      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Settle up first')
      expect(dialog).not.toHaveTextContent('Raw English')
    })

    it('leaves and goes back to the list, never asking for the household it just left', async () => {
      // Like the server: once the person has left, the household is gone for them.
      let hasLeft = false
      const { getSpy, postSpy } = mockHousehold({
        routes: {
          post: {
            [LEAVE_URL]: () => {
              hasLeft = true
              return noContentResult()
            },
          },
        },
        get: {
          '/api/v1/households': () => okResult(pageOf(hasLeft ? [] : [makeHousehold()])),
          [HOUSEHOLD_URL]: () =>
            hasLeft ? errorResult(404, 'HOUSEHOLD_NOT_FOUND') : okResult(makeDetail()),
        },
      })
      const { user, router } = await openHousehold()
      const loadsBefore = callsTo(getSpy, HOUSEHOLD_URL).length

      await user.click(await screen.findByRole('button', { name: 'Leave household' }))
      const dialog = await screen.findByRole('alertdialog')
      await user.click(within(dialog).getByRole('button', { name: 'Leave' }))

      expect(await screen.findByText('No household yet')).toBeInTheDocument()
      expect(screen.getByText('You left the household.')).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/households')
      expect(postSpy).toHaveBeenCalledWith(LEAVE_URL, {
        params: { path: { household_id: HOUSEHOLD_ID } },
      })
      expect(callsTo(getSpy, HOUSEHOLD_URL)).toHaveLength(loadsBefore)
    })

    it('warns the last person that the household and its history will be deleted', async () => {
      mockHousehold({
        detail: makeDetail({ member_count: 1, members: [makeDetail().members[0] as never] }),
      })
      const { user } = await openHousehold()

      await user.click(await screen.findByRole('button', { name: 'Leave household' }))

      const dialog = await screen.findByRole('alertdialog')
      expect(dialog).toHaveTextContent('the household and its whole history will be deleted')
    })

    it('does not warn when others stay', async () => {
      mockHousehold()
      const { user } = await openHousehold()

      await user.click(await screen.findByRole('button', { name: 'Leave household' }))

      expect(await screen.findByRole('alertdialog')).not.toHaveTextContent('whole history')
    })
  })

  describe('invites', () => {
    const INVITE = {
      id: 'i1',
      invited_by_member_id: AYSE_ID,
      created_at: '2026-03-01T00:00:00Z',
      expires_at: '2026-03-08T12:00:00Z',
    }

    it('shows a new link once, with the token in the fragment, and says how long it works', async () => {
      const { postSpy } = mockHousehold({
        routes: {
          post: {
            [INVITES_URL]: okResult(
              { id: 'i2', token: 'secret-token_123', expires_at: '2026-03-08T12:00:00Z' },
              201,
            ),
          },
        },
      })
      const { user } = await openHousehold()

      await user.click(await screen.findByRole('button', { name: 'Create invite link' }))

      const dialog = await screen.findByRole('dialog', { name: 'Invite link' })
      expect(dialog).toHaveTextContent('works once and expires after 7 days')
      const field = within(dialog).getByLabelText('Invite link')
      expect(field).toHaveAttribute('readonly')
      expect(field).toHaveValue(`${window.location.origin}/households/join#secret-token_123`)
      expect(postSpy).toHaveBeenCalledWith(INVITES_URL, {
        params: { path: { household_id: HOUSEHOLD_ID } },
      })
    })

    it('copies the link', async () => {
      mockHousehold({
        routes: {
          post: {
            [INVITES_URL]: okResult(
              { id: 'i2', token: 'tok', expires_at: '2026-03-08T12:00:00Z' },
              201,
            ),
          },
        },
      })
      const { user } = await openHousehold()
      const writeText = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })

      await user.click(await screen.findByRole('button', { name: 'Create invite link' }))
      const dialog = await screen.findByRole('dialog', { name: 'Invite link' })
      await user.click(within(dialog).getByRole('button', { name: 'Copy link' }))

      expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/households/join#tok`)
      expect(await screen.findByText('Link copied.')).toBeInTheDocument()
    })

    it('says so when copying fails, leaving the link to select by hand', async () => {
      mockHousehold({
        routes: {
          post: {
            [INVITES_URL]: okResult(
              { id: 'i2', token: 'tok', expires_at: '2026-03-08T12:00:00Z' },
              201,
            ),
          },
        },
      })
      const { user } = await openHousehold()
      const writeText = vi.fn().mockRejectedValue(new Error('denied'))
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })

      await user.click(await screen.findByRole('button', { name: 'Create invite link' }))
      const dialog = await screen.findByRole('dialog', { name: 'Invite link' })
      await user.click(within(dialog).getByRole('button', { name: 'Copy link' }))

      expect(await screen.findByText(/Could not copy/)).toBeInTheDocument()
      expect(within(dialog).getByLabelText('Invite link')).toBeVisible()
    })

    it('lists open invites with who made them and when they expire, and revokes one', async () => {
      const { deleteSpy } = mockHousehold({
        invites: [INVITE],
        routes: { delete: { [INVITE_URL]: noContentResult() } },
      })
      const { user } = await openHousehold()

      const list = await screen.findByRole('list', { name: 'Open invites' })
      expect(list).toHaveTextContent('Made by Ayşe, expires')
      await user.click(within(list).getByRole('button', { name: /Revoke/ }))

      expect(await screen.findByText('Invite revoked.')).toBeInTheDocument()
      expect(deleteSpy).toHaveBeenCalledWith(INVITE_URL, {
        params: { path: { household_id: HOUSEHOLD_ID, invite_id: 'i1' } },
      })
    })

    it('says so when there are no open invites', async () => {
      mockHousehold()
      await openHousehold()

      expect(await screen.findByText('No open invites.')).toBeInTheDocument()
    })
  })

  describe('renaming and other states', () => {
    it('renames the household', async () => {
      const { patchSpy } = mockHousehold({
        routes: { patch: { [HOUSEHOLD_URL]: okResult(makeHousehold({ name: 'Home' })) } },
      })
      const { user } = await openHousehold()

      await user.click(screen.getByRole('button', { name: 'Rename' }))
      const dialog = await screen.findByRole('dialog', { name: 'Rename household' })
      const name = within(dialog).getByLabelText('Name')
      expect(name).toHaveValue('Our flat')
      await user.clear(name)
      await user.type(name, 'Home')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Household renamed.')).toBeInTheDocument()
      expect(patchSpy).toHaveBeenCalledWith(HOUSEHOLD_URL, {
        params: { path: { household_id: HOUSEHOLD_ID } },
        body: { name: 'Home' },
      })
    })

    it('says a household that is not found, or not the person’s, is not there', async () => {
      mockApi({
        get: {
          '/api/v1/auth/me': okResult(testUser),
          '/api/v1/health': healthy(),
          '/api/v1/households': okResult(pageOf([])),
          [HOUSEHOLD_URL]: errorResult(404, 'HOUSEHOLD_NOT_FOUND'),
        },
      })
      renderApp(`/households/${HOUSEHOLD_ID}`)

      expect(
        await screen.findByRole('heading', { name: 'Household not found' }),
      ).toBeInTheDocument()
    })
  })
})

describe('household page in Turkish', () => {
  afterEach(() => {
    setActiveLanguage('en')
    vi.restoreAllMocks()
  })

  it('words the balances without gluing endings to names or amounts', async () => {
    setActiveLanguage('tr')
    mockHousehold({
      balances: makeBalances([
        payment(ME_ID, AYSE_ID, 2_500),
        payment(BORA_ID, ME_ID, 1_200, 'GBP'),
        payment(AYSE_ID, BORA_ID, 500, 'USD'),
      ]),
    })
    renderApp(`/households/${HOUSEHOLD_ID}`)

    expect(await screen.findByText(`Ayşe alacaklı: ${eur(2_500)} borcun var`)).toBeInTheDocument()
    expect(screen.getByText(`Bora sana borçlu: ${formatMoney(1_200, 'GBP')}`)).toBeInTheDocument()
    expect(
      screen.getByText(`Ayşe borçlu, Bora alacaklı: ${formatMoney(500, 'USD')}`),
    ).toBeInTheDocument()
  })

  it('explains a refusal to leave in Turkish, not with the server’s English', async () => {
    setActiveLanguage('tr')
    mockHousehold({
      routes: { post: { [LEAVE_URL]: errorResult(409, 'BALANCE_NOT_ZERO', 'Raw English') } },
    })
    const user = userEvent.setup()
    renderApp(`/households/${HOUSEHOLD_ID}`)

    await user.click(await screen.findByRole('button', { name: 'Evden ayrıl' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Ayrıl' }))

    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent('Önce hesaplaş')
    expect(alert).not.toHaveTextContent('Raw English')
  })
})
