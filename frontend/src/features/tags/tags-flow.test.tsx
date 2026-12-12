import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import type { Transaction } from '@/features/transactions/api'
import { errorResult, healthy, mockApi, noContentResult, okResult, testUser } from '@/test/api-mock'
import { renderApp } from '@/test/render'

import type { Tag } from './api'

const TRANSACTIONS_URL = '/api/v1/transactions'
const TRANSACTION_URL = '/api/v1/transactions/{transaction_id}'
const TAGS_URL = '/api/v1/tags'
const TAG_URL = '/api/v1/tags/{tag_id}'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const TIMESTAMP = '2026-01-01T00:00:00Z'

const bank: Account = {
  id: id(1),
  name: 'Bank',
  type: 'bank',
  currency: 'EUR',
  opening_balance_minor: 0,
  current_balance_minor: 0,
  is_archived: false,
  created_at: TIMESTAMP,
  updated_at: TIMESTAMP,
}
const food: Category = {
  id: id(10),
  name: 'Food',
  kind: 'expense',
  color: '#f97316',
  icon: 'utensils',
  parent_id: null,
  created_at: TIMESTAMP,
  updated_at: TIMESTAMP,
}

function makeTag(n: number, name: string): Tag {
  return { id: id(20 + n), name, created_at: TIMESTAMP, updated_at: TIMESTAMP }
}
const work = makeTag(1, 'work')
const trip = makeTag(2, 'trip')

function makeTransaction(tags: Transaction['tags']): Transaction {
  return {
    id: id(100),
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
    tags,
    receipt_count: 0,
    created_at: TIMESTAMP,
    updated_at: TIMESTAMP,
  }
}

function page(data: readonly unknown[]) {
  return okResult({ data, meta: { page: 1, page_size: 25, total: data.length } })
}

interface Setup {
  transactions?: Transaction[]
  tags?: Tag[]
  routes?: Omit<Parameters<typeof mockApi>[0], 'get'>
  tagsResult?: ReturnType<typeof okResult>
}

async function openTransactions(
  path = '/transactions',
  { transactions = [], tags = [work, trip], routes = {}, tagsResult }: Setup = {},
) {
  const spies = mockApi({
    get: {
      '/api/v1/auth/me': okResult(testUser),
      '/api/v1/health': healthy(),
      '/api/v1/accounts': page([bank]),
      '/api/v1/categories': page([food]),
      // A function, so a test can change `tags` after creating one.
      [TAGS_URL]: () => tagsResult ?? page(tags),
      [TRANSACTIONS_URL]: page(transactions),
    },
    ...routes,
  })
  const user = userEvent.setup()
  const rendered = renderApp(path)
  await screen.findByRole('heading', { level: 1, name: 'Transactions' })
  return { user, ...spies, ...rendered }
}

describe('tags on transactions', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows a transaction’s tags as quiet badges', async () => {
    await openTransactions('/transactions', {
      transactions: [makeTransaction([{ id: work.id, name: 'work' }])],
    })

    const row = await screen.findByRole('row', { name: /Bakery/ })
    expect(within(row).getByText('work')).toBeInTheDocument()
  })

  it('filters by tag and keeps the choice in the URL', async () => {
    const { user, router, getSpy } = await openTransactions()

    await user.click(await screen.findByRole('combobox', { name: 'Tag' }))
    await user.click(await screen.findByRole('option', { name: 'trip' }))

    await waitFor(() => {
      expect(router.state.location.search).toBe(`?tag=${trip.id}`)
    })
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(TRANSACTIONS_URL, {
        params: { query: expect.objectContaining({ tag_id: trip.id }) as unknown },
      })
    })
  })

  it('reads the tag filter from the URL', async () => {
    await openTransactions(`/transactions?tag=${work.id}`)

    expect(await screen.findByRole('combobox', { name: 'Tag' })).toHaveTextContent('work')
    expect(screen.getAllByRole('button', { name: 'Clear filters' }).length).toBeGreaterThan(0)
  })

  it('hides the tag filter while there are no tags', async () => {
    await openTransactions('/transactions', { tags: [] })

    await screen.findByText('No transactions yet')
    expect(screen.queryByRole('combobox', { name: 'Tag' })).not.toBeInTheDocument()
  })

  it('still lists transactions when the tags fail to load', async () => {
    await openTransactions('/transactions', {
      transactions: [makeTransaction([])],
      tagsResult: errorResult(500, 'INTERNAL_ERROR'),
    })

    expect(await screen.findByRole('row', { name: /Bakery/ })).toBeInTheDocument()
  })
})

describe('tag picker in the transaction form', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function openNewForm(setup: Setup = {}) {
    const opened = await openTransactions('/transactions', setup)
    await screen.findByText('No transactions yet')
    await opened.user.click(screen.getByRole('button', { name: 'New transaction' }))
    const dialog = await screen.findByRole('dialog', { name: 'New transaction' })
    return { ...opened, dialog }
  }

  it('adds an existing tag and sends its id', async () => {
    const created = makeTransaction([{ id: work.id, name: 'work' }])
    const { user, dialog, postSpy } = await openNewForm({
      routes: { post: { [TRANSACTIONS_URL]: okResult(created, 201) } },
    })

    await user.click(within(dialog).getByRole('button', { name: 'Add a tag' }))
    await user.click(await screen.findByRole('option', { name: 'work' }))
    expect(within(dialog).getByRole('button', { name: 'Remove tag work' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))
    await user.click(await screen.findByRole('option', { name: 'Food' }))
    await user.type(within(dialog).getByLabelText('Amount (EUR)'), '12.50')
    await user.click(within(dialog).getByRole('button', { name: 'Add transaction' }))

    expect(await screen.findByText('Expense added.')).toBeInTheDocument()
    expect(postSpy).toHaveBeenCalledWith(TRANSACTIONS_URL, {
      body: expect.objectContaining({ tag_ids: [work.id] }) as unknown,
    })
  })

  it('removes a chosen tag', async () => {
    const { user, dialog } = await openNewForm()
    await user.click(within(dialog).getByRole('button', { name: 'Add a tag' }))
    await user.click(await screen.findByRole('option', { name: 'work' }))

    await user.click(within(dialog).getByRole('button', { name: 'Remove tag work' }))

    expect(
      within(dialog).queryByRole('button', { name: 'Remove tag work' }),
    ).not.toBeInTheDocument()
  })

  it('creates a new tag by typing its name', async () => {
    const holiday = makeTag(3, 'holiday')
    const tags = [work, trip]
    const { user, dialog, postSpy } = await openNewForm({
      tags,
      routes: {
        post: {
          [TAGS_URL]: () => {
            tags.push(holiday)
            return okResult(holiday, 201)
          },
        },
      },
    })

    await user.click(within(dialog).getByRole('button', { name: 'Add a tag' }))
    await user.type(await screen.findByPlaceholderText('Search or type a new tag…'), 'holiday')
    await user.click(await screen.findByRole('option', { name: 'Create “holiday”' }))

    expect(postSpy).toHaveBeenCalledWith(TAGS_URL, { body: { name: 'holiday' } })
    expect(
      await within(dialog).findByRole('button', { name: 'Remove tag holiday' }),
    ).toBeInTheDocument()
  })

  it('does not offer to create a tag that exists in another case', async () => {
    const { user, dialog } = await openNewForm()

    await user.click(within(dialog).getByRole('button', { name: 'Add a tag' }))
    await user.type(await screen.findByPlaceholderText('Search or type a new tag…'), 'WORK')

    expect(await screen.findByRole('option', { name: 'work' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Create/ })).not.toBeInTheDocument()
  })

  it('searches the names, not the hidden ids', async () => {
    const { user, dialog } = await openNewForm()

    await user.click(within(dialog).getByRole('button', { name: 'Add a tag' }))
    // Every id in these tests has a 0 in it; no name has.
    await user.type(await screen.findByPlaceholderText('Search or type a new tag…'), '0')

    expect(await screen.findByRole('option', { name: 'Create “0”' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'work' })).not.toBeInTheDocument()
  })

  it('says so when the server already has that name', async () => {
    const { user, dialog } = await openNewForm({
      routes: { post: { [TAGS_URL]: errorResult(409, 'TAG_NAME_TAKEN') } },
    })

    await user.click(within(dialog).getByRole('button', { name: 'Add a tag' }))
    await user.type(await screen.findByPlaceholderText('Search or type a new tag…'), 'holiday')
    await user.click(await screen.findByRole('option', { name: 'Create “holiday”' }))

    expect(await screen.findByText('You already have a tag with this name.')).toBeInTheDocument()
  })

  it('sends only the tags when an edit changes only the tags', async () => {
    const tagged = makeTransaction([{ id: work.id, name: 'work' }])
    const { user, patchSpy } = await openTransactions('/transactions', {
      transactions: [tagged],
      routes: { patch: { [TRANSACTION_URL]: okResult({ ...tagged, tags: [] }) } },
    })
    const row = await screen.findByRole('row', { name: /Bakery/ })

    await user.click(within(row).getByRole('button', { name: 'Transaction actions' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit expense' })
    await user.click(within(dialog).getByRole('button', { name: 'Remove tag work' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await screen.findByText('Transaction saved.')
    expect(patchSpy).toHaveBeenCalledWith(TRANSACTION_URL, {
      params: { path: { transaction_id: tagged.id } },
      body: { tag_ids: [] },
    })
  })
})

describe('managing tags', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function openManage(setup: Setup = {}) {
    const opened = await openTransactions('/transactions', setup)
    await opened.user.click(screen.getByRole('button', { name: 'Manage tags' }))
    const dialog = await screen.findByRole('dialog', { name: 'Your tags' })
    return { ...opened, dialog }
  }

  it('lists the tags, or says there are none', async () => {
    const { dialog } = await openManage()
    expect(await within(dialog).findByRole('listitem', { name: 'work' })).toBeInTheDocument()
    expect(within(dialog).getByRole('listitem', { name: 'trip' })).toBeInTheDocument()
  })

  it('has an empty state', async () => {
    const { dialog } = await openManage({ tags: [] })

    expect(await within(dialog).findByText(/no tags yet/i)).toBeInTheDocument()
  })

  it('renames a tag', async () => {
    const { user, dialog, patchSpy } = await openManage({
      routes: { patch: { [TAG_URL]: okResult({ ...work, name: 'office' }) } },
    })

    await user.click(await within(dialog).findByRole('button', { name: 'Rename tag work' }))
    const input = within(dialog).getByLabelText('New name')
    await user.clear(input)
    await user.type(input, 'office')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Tag renamed.')).toBeInTheDocument()
    expect(patchSpy).toHaveBeenCalledWith(TAG_URL, {
      params: { path: { tag_id: work.id } },
      body: { name: 'office' },
    })
  })

  it('shows a duplicate name as an error and keeps editing', async () => {
    const { user, dialog } = await openManage({
      routes: { patch: { [TAG_URL]: errorResult(409, 'TAG_NAME_TAKEN') } },
    })

    await user.click(await within(dialog).findByRole('button', { name: 'Rename tag work' }))
    const input = within(dialog).getByLabelText('New name')
    await user.clear(input)
    await user.type(input, 'TRIP')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await within(dialog).findByText('You already have a tag with this name.')).toBeVisible()
    expect(within(dialog).getByLabelText('New name')).toBeInTheDocument()
  })

  it('rejects an empty name without calling the API', async () => {
    const { user, dialog, patchSpy } = await openManage()

    await user.click(await within(dialog).findByRole('button', { name: 'Rename tag work' }))
    await user.clear(within(dialog).getByLabelText('New name'))
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await within(dialog).findByText('Enter a name.')).toBeInTheDocument()
    expect(patchSpy).not.toHaveBeenCalled()
  })

  it('asks before deleting and says the transactions are kept', async () => {
    const { user, dialog, deleteSpy } = await openManage({
      routes: { delete: { [TAG_URL]: noContentResult() } },
    })

    await user.click(await within(dialog).findByRole('button', { name: 'Delete tag work' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete this tag?' })
    expect(confirm).toHaveTextContent('The transactions are kept.')
    expect(deleteSpy).not.toHaveBeenCalled()
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Tag deleted.')).toBeInTheDocument()
    expect(deleteSpy).toHaveBeenCalledWith(TAG_URL, { params: { path: { tag_id: work.id } } })
  })

  it('offers a retry when the tags fail to load', async () => {
    const { dialog } = await openManage({ tagsResult: errorResult(500, 'INTERNAL_ERROR') })

    expect(await within(dialog).findByText('Could not load your tags.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
