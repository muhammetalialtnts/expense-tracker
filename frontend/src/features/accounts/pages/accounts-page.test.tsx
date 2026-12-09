import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { formatMoney } from '@/lib/money'
import { errorResult, healthy, mockApi, type MockResult, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import type { Account } from '../api'

const ACCOUNTS_URL = '/api/v1/accounts'
const ACCOUNT_URL = '/api/v1/accounts/{account_id}'

function makeAccount(overrides: Partial<Account>): Account {
  return {
    id: '00000000-0000-4000-8000-0000000000a1',
    name: 'Wallet',
    type: 'cash',
    currency: 'USD',
    opening_balance_minor: 0,
    current_balance_minor: 0,
    is_archived: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const bank = makeAccount({
  id: '00000000-0000-4000-8000-0000000000a2',
  name: 'Main bank',
  type: 'bank',
  current_balance_minor: 123_456,
})
const card = makeAccount({
  id: '00000000-0000-4000-8000-0000000000a3',
  name: 'Visa',
  type: 'credit_card',
  currency: 'EUR',
  current_balance_minor: -4250,
})
const oldCash = makeAccount({
  id: '00000000-0000-4000-8000-0000000000a4',
  name: 'Old cash',
  is_archived: true,
})

function page(accounts: Account[]) {
  return okResult({ data: accounts, meta: { page: 1, page_size: 100, total: accounts.length } })
}

interface ListQuery {
  params: { query: { include_archived: boolean } }
}

/** Answers the list like the backend: archived accounts only when asked for. */
function listAccounts(accounts: Account[]) {
  return (init: unknown) => {
    const includeArchived = (init as ListQuery).params.query.include_archived
    return page(accounts.filter((account) => includeArchived || !account.is_archived))
  }
}

type ApiRoutes = Parameters<typeof mockApi>[0]

/** Signed in as `testUser`, with `list` answering `GET /accounts`. */
function mockAccounts(list: (init: unknown) => MockResult, routes: Omit<ApiRoutes, 'get'> = {}) {
  return mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      [ACCOUNTS_URL]: list,
    },
    ...routes,
  })
}

async function openAccounts() {
  const user = userEvent.setup()
  renderApp('/accounts')
  await screen.findByRole('heading', { level: 1, name: 'Accounts' })
  return user
}

const cardFor = (name: string) => screen.getByRole('group', { name })

describe('accounts page', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows each account with its type, currency and current balance', async () => {
    mockAccounts(listAccounts([bank, card]))
    await openAccounts()

    const bankCard = await screen.findByRole('group', { name: 'Main bank' })
    expect(bankCard).toHaveTextContent('Bank account · USD')
    expect(bankCard).toHaveTextContent(formatMoney(123_456, 'USD'))
    const visa = cardFor('Visa')
    expect(visa).toHaveTextContent('Credit card · EUR')
    expect(within(visa).getByText(formatMoney(-4250, 'EUR'))).toHaveClass('text-destructive')
  })

  it('hides archived accounts until asked', async () => {
    mockAccounts(listAccounts([bank, oldCash]))
    const user = await openAccounts()
    await screen.findByRole('group', { name: 'Main bank' })
    expect(screen.queryByRole('group', { name: 'Old cash' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('switch', { name: 'Show archived' }))

    const archived = await screen.findByRole('group', { name: 'Old cash' })
    expect(archived).toHaveTextContent('Archived')
  })

  it('invites you to add an account when there are none', async () => {
    mockAccounts(listAccounts([]))
    await openAccounts()

    expect(await screen.findByText('No active accounts')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add your first account' })).toBeInTheDocument()
  })

  it('offers a retry when loading fails', async () => {
    let calls = 0
    mockAccounts(() => {
      calls += 1
      return calls === 1 ? errorResult(500, 'INTERNAL_ERROR') : page([bank])
    })
    const user = await openAccounts()

    await screen.findByText('Could not load your accounts.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('group', { name: 'Main bank' })).toBeInTheDocument()
  })

  it('creates an account in your default currency', async () => {
    const created = makeAccount({ name: 'Savings jar', currency: testUser.default_currency })
    const accounts: Account[] = []
    const { postSpy } = mockAccounts((init) => listAccounts(accounts)(init), {
      post: {
        [ACCOUNTS_URL]: () => {
          accounts.push(created)
          return okResult(created, 201)
        },
      },
    })
    const user = await openAccounts()
    await screen.findByText('No active accounts')

    await user.click(screen.getByRole('button', { name: 'New account' }))
    const dialog = await screen.findByRole('dialog', { name: 'New account' })
    expect(within(dialog).getByRole('combobox', { name: 'Currency' })).toHaveTextContent('EUR')
    await user.type(within(dialog).getByLabelText('Name'), 'Savings jar')
    await user.type(within(dialog).getByLabelText('Opening balance'), '250.5')
    await user.click(within(dialog).getByRole('button', { name: 'Add account' }))

    expect(await screen.findByText('Savings jar added.')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    // The list refetches after the create, so the new card appears.
    expect(await screen.findByRole('group', { name: 'Savings jar' })).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(ACCOUNTS_URL, {
      body: { name: 'Savings jar', type: 'bank', currency: 'EUR', opening_balance_minor: 25050 },
    })
  })

  it('validates the opening balance before sending', async () => {
    const { postSpy } = mockAccounts(listAccounts([]))
    const user = await openAccounts()
    await screen.findByText('No active accounts')

    await user.click(screen.getByRole('button', { name: 'New account' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Name'), 'Cash')
    await user.type(within(dialog).getByLabelText('Opening balance'), '10.005')
    await user.click(within(dialog).getByRole('button', { name: 'Add account' }))

    expect(
      await within(dialog).findByText(
        'Enter an amount with up to 2 decimals, like 1250.50 or -300.',
      ),
    ).toBeInTheDocument()
    expect(postSpy).not.toHaveBeenCalled()
  })

  it('shows a taken name on the name field', async () => {
    mockAccounts(listAccounts([]), {
      post: { [ACCOUNTS_URL]: errorResult(409, 'ACCOUNT_NAME_TAKEN') },
    })
    const user = await openAccounts()
    await screen.findByText('No active accounts')

    await user.click(screen.getByRole('button', { name: 'New account' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Name'), 'Wallet')
    await user.click(within(dialog).getByRole('button', { name: 'Add account' }))

    expect(
      await within(dialog).findByText('You already have an account with this name.'),
    ).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Name')).toHaveFocus()
  })

  it('edits only the changed fields and cannot change the currency', async () => {
    const { patchSpy } = mockAccounts(listAccounts([bank]), {
      patch: { [ACCOUNT_URL]: okResult({ ...bank, name: 'Everyday' }) },
    })
    const user = await openAccounts()
    await screen.findByRole('group', { name: 'Main bank' })

    await user.click(screen.getByRole('button', { name: 'Actions for Main bank' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit account' })
    expect(within(dialog).queryByRole('combobox', { name: 'Currency' })).not.toBeInTheDocument()
    expect(within(dialog).getByLabelText('Opening balance')).toHaveValue('0.00')
    const name = within(dialog).getByLabelText('Name')
    await user.clear(name)
    await user.type(name, 'Everyday')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Everyday saved.')).toBeInTheDocument()
    expect(patchSpy).toHaveBeenCalledWith(ACCOUNT_URL, {
      params: { path: { account_id: bank.id } },
      body: { name: 'Everyday' },
    })
  })

  it('archives an account from its menu', async () => {
    const { patchSpy } = mockAccounts(listAccounts([bank]), {
      patch: { [ACCOUNT_URL]: okResult({ ...bank, is_archived: true }) },
    })
    const user = await openAccounts()
    await screen.findByRole('group', { name: 'Main bank' })

    await user.click(screen.getByRole('button', { name: 'Actions for Main bank' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }))

    expect(await screen.findByText('Main bank archived.')).toBeInTheDocument()
    expect(patchSpy).toHaveBeenCalledWith(ACCOUNT_URL, {
      params: { path: { account_id: bank.id } },
      body: { is_archived: true },
    })
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })
})
